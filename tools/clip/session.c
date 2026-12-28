/*
 * One scripted session in the real editor, saved frame by frame.
 *
 * It takes dithr-dev's arguments, so `dithrkit dev` starts it in dithr-dev's place. CLIP_SCRIPT
 * is the script, CLIP_SETTINGS the editor's settings folder, CLIP_FRAMES the file for the frames:
 * each is the whole window, 4 bytes a pixel, blue first. Places are in the editor's pixels.
 *
 *   size w h      the window's size, which is the editor's at a scale of 1
 *   to x y ms     move the pointer there in that time
 *   down | up     the left button
 *   click         both
 *   key Name      press a key; ctrl Name with Ctrl held
 *   hold Name ms  hold a key
 *   wait ms
 *   start | stop  save frames from here, until here
 *   still file    save this frame as a PNG
 */
#include "graphics.h"
#include "host.h"
#include <SDL3/SDL.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static dtr_host_t *host;
static Uint32      window;
static FILE       *frames;
static bool        saving;
static float       mouse_x;
static float       mouse_y;
static int         saved;

/* The system draws the pointer, so it is not in the frames. X is its edge, o its inside */
static const char *POINTER[] = {
    "X", "XX", "XoX", "XooX", "XoooX", "XooooX", "XoooooX", "XooooooX",
    "XoooooooX", "XooooooooX", "XoooooXXXXX", "XooXooX", "XoX XooX", "XX  XooX", "X    XooX", "     XXX",
};

static SDL_Surface *picture(void)
{
    SDL_Surface *read = SDL_RenderReadPixels(host->renderer, NULL);
    SDL_Surface *out  = SDL_ConvertSurface(read, SDL_PIXELFORMAT_ARGB8888);

    SDL_DestroySurface(read);
    // The editor hides it over the canvas, where it draws a pen of its own
    if (!SDL_CursorVisible()) return out;
    for (int row = 0; row < (int)SDL_arraysize(POINTER); ++row) {
        for (int col = 0; POINTER[row][col] != '\0'; ++col) {
            int x = (int)mouse_x + col;
            int y = (int)mouse_y + row;

            if (POINTER[row][col] == ' ' || x < 0 || y < 0 || x >= out->w || y >= out->h) continue;
            ((Uint32 *)((Uint8 *)out->pixels + y * out->pitch))[x] =
                POINTER[row][col] == 'X' ? 0xff000000u : 0xffffffffu;
        }
    }
    return out;
}

static void run_frame(void)
{
    uint64_t before = dtr_host_main(host)->frame_count;

    dtr_host_iterate(host);
    if (saving && dtr_host_main(host)->frame_count != before) {
        SDL_Surface *shot = picture();

        for (int y = 0; y < shot->h; ++y) {
            fwrite((Uint8 *)shot->pixels + y * shot->pitch, 4, (size_t)shot->w, frames);
        }
        SDL_DestroySurface(shot);
        ++saved;
    }
    SDL_DelayNS(200000);
}

static void run(int ms)
{
    uint64_t end = SDL_GetTicksNS() + (uint64_t)ms * SDL_NS_PER_MS;

    while (SDL_GetTicksNS() < end) run_frame();
}

static void key(SDL_Scancode code, bool down)
{
    SDL_Event event = {.type = down ? SDL_EVENT_KEY_DOWN : SDL_EVENT_KEY_UP};

    event.key.scancode = code;
    event.key.key      = SDL_GetKeyFromScancode(code, SDL_KMOD_NONE, false);
    event.key.down     = down;
    event.key.windowID = window;
    dtr_host_event(host, &event);
}

static void tap(SDL_Scancode code, bool ctrl)
{
    if (ctrl) key(SDL_SCANCODE_LCTRL, true);
    run(40);
    key(code, true);
    run(60);
    key(code, false);
    if (ctrl) key(SDL_SCANCODE_LCTRL, false);
    run(40);
}

static void button(bool down)
{
    SDL_Event event = {.type = down ? SDL_EVENT_MOUSE_BUTTON_DOWN : SDL_EVENT_MOUSE_BUTTON_UP};

    event.button.button   = SDL_BUTTON_LEFT;
    event.button.down     = down;
    event.button.clicks   = 1;
    event.button.x        = mouse_x;
    event.button.y        = mouse_y;
    event.button.windowID = window;
    dtr_host_event(host, &event);
    run(50);
}

static void move_to(float x, float y, int ms)
{
    float    from_x = mouse_x;
    float    from_y = mouse_y;
    uint64_t start  = SDL_GetTicksNS();
    float    part   = 0.0f;

    while (part < 1.0f) {
        SDL_Event event = {.type = SDL_EVENT_MOUSE_MOTION};
        float     eased;

        part  = (float)(SDL_GetTicksNS() - start) / ((float)ms * (float)SDL_NS_PER_MS);
        part  = SDL_min(part, 1.0f);
        eased = part * part * (3.0f - 2.0f * part);

        mouse_x               = SDL_roundf(from_x + (x - from_x) * eased);
        mouse_y               = SDL_roundf(from_y + (y - from_y) * eased);
        event.motion.x        = mouse_x;
        event.motion.y        = mouse_y;
        event.motion.windowID = window;
        dtr_host_event(host, &event);
        run_frame();
    }
}

static void size(int w, int h)
{
    SDL_Event event;

    SDL_SetWindowSize(host->window, w, h);
    SDL_PumpEvents();
    while (SDL_PollEvent(&event)) dtr_host_event(host, &event);
    run(200);
    printf("The editor is %dx%d\n",
           dtr_host_main(host)->graphics->width,
           dtr_host_main(host)->graphics->height);
}

static bool obey(const char *line)
{
    char  word[16];
    char  rest[1024] = "";
    char  name[64];
    float x;
    float y;
    int   ms;

    if (sscanf(line, "%15s %1023[^\n]", word, rest) < 1 || word[0] == '#') return true;
    if (!strcmp(word, "size") && sscanf(rest, "%f %f", &x, &y) == 2) size((int)x, (int)y);
    else if (!strcmp(word, "to") && sscanf(rest, "%f %f %d", &x, &y, &ms) == 3) move_to(x, y, ms);
    else if (!strcmp(word, "down")) button(true);
    else if (!strcmp(word, "up")) button(false);
    else if (!strcmp(word, "click")) button(true), button(false);
    else if (!strcmp(word, "key")) tap(SDL_GetScancodeFromName(rest), false);
    else if (!strcmp(word, "ctrl")) tap(SDL_GetScancodeFromName(rest), true);
    else if (!strcmp(word, "hold") && sscanf(rest, "%63s %d", name, &ms) == 2) {
        key(SDL_GetScancodeFromName(name), true);
        run(ms);
        key(SDL_GetScancodeFromName(name), false);
    } else if (!strcmp(word, "wait")) run(atoi(rest));
    else if (!strcmp(word, "start")) saving = true;
    else if (!strcmp(word, "stop")) saving = false;
    else if (!strcmp(word, "still")) {
        SDL_Surface *shot = picture();

        SDL_SavePNG(shot, rest);
        SDL_DestroySurface(shot);
    } else return false;
    return true;
}

int main(int argc, char **argv)
{
    dtr_console_options_t options = {.settings_dir = getenv("CLIP_SETTINGS")};
    const char           *cart    = NULL;
    FILE                 *script  = fopen(getenv("CLIP_SCRIPT"), "r");
    char                  line[1100];

    for (int i = 1; i < argc; ++i) {
        if (!strcmp(argv[i], "--editor") && i + 1 < argc) options.editor_dir = argv[++i];
        else cart = argv[i];
    }
    frames = fopen(getenv("CLIP_FRAMES"), "wb");
    if (!script || !frames || !cart || !options.editor_dir || !options.settings_dir) return 2;
    SDL_SetHint(SDL_HINT_VIDEO_DRIVER, "dummy");
    SDL_SetHint(SDL_HINT_AUDIO_DRIVER, "dummy");
    SDL_SetHint(SDL_HINT_RENDER_DRIVER, "software");
    host = dtr_host_create(cart, &options);
    if (!host) return 1;
    setvbuf(stdout, NULL, _IOLBF, 0);
    if (!isatty(0) && dtr_host_listen(host, stdin)) dtr_host_ask_on(host, stdout);
    window = SDL_GetWindowID(host->window);
    while (fgets(line, sizeof line, script)) {
        if (!obey(line)) printf("Not understood: %s", line);
    }
    printf("%d frames\n", saved);
    fclose(script);
    fclose(frames);
    dtr_host_destroy(host);
    return 0;
}
