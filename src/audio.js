import {fftSize} from './spectrum.js';

export function createAudioPlayer(audio, {initialVolume, sourceChanged, playbackFailed}) {
  let context, analyser, gain, trackUrl, liveInput;
  let volume = initialVolume;
  let onlineTrack = false;
  let loadVersion = 0;

  function setupAudio() {
    if (context) return;
    context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = fftSize;
    analyser.smoothingTimeConstant = 0;
    gain = context.createGain();
    gain.gain.value = volume;
    const source = context.createMediaElementSource(audio);
    source.connect(analyser);
    source.connect(gain).connect(context.destination);
  }

  async function play() {
    const version = loadVersion;
    try {
      setupAudio();
      // Start both on the click so each can use the same user activation.
      await Promise.all([context.resume(), audio.play()]);
    } catch {
      if (version === loadVersion && !audio.error) playbackFailed();
    }
  }

  function releaseTrackUrl() {
    if (trackUrl?.startsWith('blob:')) URL.revokeObjectURL(trackUrl);
    trackUrl = undefined;
  }

  function releaseLiveInput() {
    if (!liveInput) return;
    const previous = liveInput;
    liveInput = undefined;
    previous.node.disconnect();
    previous.stream.getTracks().forEach(track => track.stop());
  }

  function stopLiveInput() {
    if (!liveInput) return;
    const stopped = liveInput.kind;
    releaseLiveInput();
    loadVersion++;
    sourceChanged({kind: 'empty', name: 'No track loaded', stopped});
  }

  function loadSource(url, name, loop, online = false) {
    loadVersion++;
    releaseLiveInput();
    audio.pause();
    releaseTrackUrl();
    trackUrl = url;
    onlineTrack = online;
    if (online) audio.crossOrigin = 'anonymous';
    else audio.removeAttribute('crossorigin');
    audio.loop = loop;
    audio.src = url;
    sourceChanged({kind: online ? 'online' : 'local', name});
    void play();
  }

  function loadTrack(blob, name, loop) {
    loadSource(URL.createObjectURL(blob), name, loop);
  }

  function togglePlayback() {
    if (liveInput) stopLiveInput();
    else if (audio.paused) void play();
    else audio.pause();
  }

  let captureRequest = 0;

  async function startLiveInput(kind, getStream, requestIsCurrent) {
    const version = loadVersion;
    const request = ++captureRequest;
    const isCurrent = () => requestIsCurrent() && version === loadVersion && request === captureRequest;
    let stream;
    try {
      setupAudio();
      stream = await getStream();
      if (!isCurrent()) return 'cancelled';
      if (!stream.getAudioTracks().some(track => track.readyState === 'live')) return 'no-audio';
      await context.resume();
      if (!isCurrent()) return 'cancelled';

      const node = context.createMediaStreamSource(stream);
      node.connect(analyser);
      releaseLiveInput();
      liveInput = {kind, stream, node};
      for (const track of stream.getTracks()) {
        track.addEventListener('ended', () => {
          if (liveInput?.stream === stream) stopLiveInput();
        }, {once: true});
      }

      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      releaseTrackUrl();
      onlineTrack = false;
      loadVersion++;
      sourceChanged({kind, name: kind === 'mic' ? 'Microphone' : 'Shared tab audio'});
      return 'started';
    } catch (error) {
      if (isCurrent()) throw error;
      return 'cancelled';
    } finally {
      if (stream && liveInput?.stream !== stream) stream.getTracks().forEach(track => track.stop());
    }
  }

  return {
    loadSource,
    loadTrack,
    togglePlayback,
    stopLiveInput,
    startMicrophone() {
      return startLiveInput('mic', () => navigator.mediaDevices.getUserMedia({
        audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false},
        video: false
      }), () => true);
    },
    shareTabAudio(dialogIsCurrent) {
      return startLiveInput('tab', () => navigator.mediaDevices.getDisplayMedia({
        video: {displaySurface: 'browser'},
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          suppressLocalAudioPlayback: false
        },
        selfBrowserSurface: 'exclude',
        monitorTypeSurfaces: 'exclude',
        systemAudio: 'exclude'
      }), dialogIsCurrent);
    },
    setVolume(value) {
      volume = value;
      gain?.gain.setTargetAtTime(value, context.currentTime, .025);
    },
    get hasSource() { return Boolean(trackUrl || liveInput); },
    get onlineTrack() { return onlineTrack; },
    get liveSource() { return liveInput?.kind; },
    get playing() { return Boolean(liveInput || (!audio.paused && !audio.ended)); },
    get sampleRate() { return context?.sampleRate ?? 48000; },
    readFrequencyData(frequencies) {
      if (!analyser || !this.playing) return false;
      analyser.getFloatFrequencyData(frequencies);
      return true;
    }
  };
}
