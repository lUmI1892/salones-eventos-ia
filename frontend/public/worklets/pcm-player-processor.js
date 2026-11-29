/* AudioWorklet de reproducción PCM en cola con vaciado inmediato en barge-in y medición RMS */
class PcmPlayerProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.queue = [];
    this.readIndex = 0;
    this.blocksSinceReport = 0;
    this.sumSquares = 0;
    this.sampleCount = 0;
    this.wasActive = false;

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === "push" && msg.samples) {
        this.queue.push(msg.samples);
      } else if (msg.type === "clear") {
        this.queue = [];
        this.readIndex = 0;
        this.blocksSinceReport = 0;
        this.sumSquares = 0;
        this.sampleCount = 0;
        if (this.wasActive) {
          this.wasActive = false;
          this.port.postMessage({ rms: 0 });
        }
      }
    };
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || !output[0]) return true;
    const channel = output[0];
    let outIdx = 0;
    let hadAudio = false;

    while (outIdx < channel.length) {
      if (this.queue.length === 0) {
        channel[outIdx++] = 0;
        continue;
      }

      hadAudio = true;
      const current = this.queue[0];
      const available = current.length - this.readIndex;
      const needed = channel.length - outIdx;
      const toCopy = Math.min(available, needed);

      for (let i = 0; i < toCopy; i++) {
        const sample = current[this.readIndex + i];
        channel[outIdx + i] = sample;
        this.sumSquares += sample * sample;
      }

      this.sampleCount += toCopy;
      outIdx += toCopy;
      this.readIndex += toCopy;

      if (this.readIndex >= current.length) {
        this.queue.shift();
        this.readIndex = 0;
      }
    }

    if (hadAudio) {
      this.wasActive = true;
      this.blocksSinceReport += 1;
      if (this.blocksSinceReport >= 6) {
        const rms =
          this.sampleCount > 0 ? Math.sqrt(this.sumSquares / this.sampleCount) : 0;
        this.port.postMessage({ rms });
        this.blocksSinceReport = 0;
        this.sumSquares = 0;
        this.sampleCount = 0;
      }
    } else if (this.wasActive) {
      this.wasActive = false;
      this.blocksSinceReport = 0;
      this.sumSquares = 0;
      this.sampleCount = 0;
      this.port.postMessage({ rms: 0 });
    }

    return true;
  }
}

registerProcessor("pcm-player-processor", PcmPlayerProcessor);
