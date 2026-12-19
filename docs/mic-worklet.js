// The microphone, brought down to the 16 kHz mono the recogniser wants, in pieces of a tenth of a second.
class Mic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;   // input samples for each one sent on
    this.at = 0;                      // where the next output sample falls in the input, counted from this block's start
    this.sum = 0;
    this.count = 0;
    this.out = new Float32Array(1600);
    this.n = 0;
  }

  process(inputs) {
    const x = inputs[0] && inputs[0][0];
    if (!x) return true;
    for (let i = 0; i < x.length; i++) {      // the mean of each stretch: a plain low-pass, enough for speech
      this.sum += x[i];
      this.count++;
      this.at++;
      if (this.at >= this.step) {
        this.at -= this.step;
        this.out[this.n++] = this.sum / this.count;
        this.sum = this.count = 0;
        if (this.n === this.out.length) {
          this.port.postMessage(this.out, [this.out.buffer]);
          this.out = new Float32Array(1600);
          this.n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
