// In-app cameras shoot 16:9, like the phone's camera app: tall (9:16) when the phone is upright.
import { coverCrop } from '../streaks/filters';

// The current video frame, centre-cropped to exactly 9:16 (what the viewfinder shows).
export function drawTall(video) {
  const { sx, sy, sw, sh } = coverCrop(video.videoWidth, video.videoHeight, 9, 16);
  const canvas = document.createElement('canvas');
  canvas.width = sw; canvas.height = sh;
  canvas.getContext('2d').drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas;
}
