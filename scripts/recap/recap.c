// Standalone browser decoder for a single local 1080p MPEG-1 stream.
// PL_MPEG (MIT). Build instructions and license in docs/recap.md.
#define PLM_NO_STDIO
#define PL_MPEG_IMPLEMENTATION
#include "pl_mpeg.h"

static plm_video_t *video;
static plm_frame_t *frame;
static unsigned char pixels[1920 * 1080 * 4];

unsigned char *reserve_video(unsigned int size) {
    return size <= 16000000 ? malloc(size) : NULL;
}
int start_video(unsigned char *bytes, unsigned int size) {
    if (!bytes || video) return 0;
    video = plm_video_create_with_buffer(plm_buffer_create_with_memory(bytes, size, 0), 1);
    memset(pixels, 255, sizeof(pixels));
    return video && plm_video_get_width(video)==1920 && plm_video_get_height(video)==1080;
}
int step_video(void) {
    frame = plm_video_decode(video);
    return frame && frame->width == 1920 && frame->height == 1080;
}
unsigned char *draw_video(void) {
    plm_frame_to_rgba(frame, pixels, 1920 * 4);
    return pixels;
}
