export class ClassroomCameraSession {
  constructor(mediaDevices, onEnded = () => {}) {
    this.mediaDevices = mediaDevices;
    this.onEnded = onEnded;
    this.stream = null;
    this.generation = 0;
  }

  async start(deviceId) {
    const generation = ++this.generation;
    this.stopTracks();
    const stream = await this.mediaDevices.getUserMedia({
      audio: false,
      video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'environment' },
    });
    if (generation !== this.generation) { stream.getTracks().forEach((track) => track.stop()); return null; }
    this.stream = stream;
    stream.getVideoTracks().forEach((track) => {
      track.addEventListener?.('ended', () => {
        if (this.stream !== stream) return;
        this.stop();
        this.onEnded();
      }, { once: true });
    });
    return stream;
  }

  stopTracks() {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }

  stop() { this.generation++; this.stopTracks(); }
}
