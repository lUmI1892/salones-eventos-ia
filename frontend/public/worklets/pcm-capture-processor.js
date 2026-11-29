/* AudioWorklet de captura de micrófono: remuestrea a targetSampleRate y emite PCM16 LE */
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.targetSampleRate = opts.targetSampleRate || 16000;
    this.sourceSampleRate = sampleRate;
    this.ratio = this.sourceSampleRate / this.targetSampleRate;
    this.frameSamples = Math.round(this.targetSampleRate * 0.04); // ~40ms
    this.outBuffer = new Int16Array(this.frameSamples);
    this.outIndex = 0;
    this.srcCursor = 0;
    this.sumSquares = 0;

    this.port.onmessage = (event) => {
      if (event.data && event.data.type === "setRate" && event.data.sampleRate) {
        this.targetSampleRate = event.data.sampleRate;
        this.ratio = this.sourceSampleRate / this.targetSampleRate;
        this.frameSamples = Math.round(this.targetSampleRate * 0.04);
        this.outBuffer = new Int16Array(this.frameSamples);
        this.outIndex = 0;
        this.srcCursor = 0;
        this.sumSquares = 0;
      }
    };
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channel = input[0];
    while (this.srcCursor < channel.length) {
      const idx = Math.floor(this.srcCursor);
      const frac = this.srcCursor - idx;
      const s0 = channel[idx];
      const s1 = idx + 1 < channel.length ? channel[idx + 1] : s0;
      const sample = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));

      this.sumSquares += sample * sample;
      this.outBuffer[this.outIndex++] =
        sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);

      if (this.outIndex >= this.frameSamples) {
        const rms = Math.sqrt(this.sumSquares / this.frameSamples);
        const copy = this.outBuffer.slice();
        this.port.postMessage({ pcm16: copy.buffer, rms }, [copy.buffer]);
        this.outIndex = 0;
        this.sumSquares = 0;
      }

      this.srcCursor += this.ratio;
    }

    this.srcCursor -= channel.length;
    return true;
  }
}

registerProcessor("pcm-capture-processor", PcmCaptureProcessor);
