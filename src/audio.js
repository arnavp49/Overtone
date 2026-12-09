import {fftSize} from './spectrum.js';

export function createAudioPlayer(audio, {initialVolume, sourceChanged, playbackFailed}) {
  let context, analyser, gain, trackUrl, sharedTab;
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

  function releaseSharedTab() {
    if (!sharedTab) return;
    const previous = sharedTab;
    sharedTab = undefined;
    previous.node.disconnect();
    previous.stream.getTracks().forEach(track => track.stop());
  }

  function stopTabAudio() {
    if (!sharedTab) return;
    releaseSharedTab();
    loadVersion++;
    sourceChanged({kind: 'empty', name: 'No track loaded'});
  }

  function loadSource(url, name, loop, online = false) {
    loadVersion++;
    releaseSharedTab();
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
    if (sharedTab) stopTabAudio();
    else if (audio.paused) void play();
    else audio.pause();
  }

  async function shareTabAudio(dialogIsCurrent) {
    const version = loadVersion;
    const isCurrent = () => dialogIsCurrent() && version === loadVersion;
    let stream;
    try {
      setupAudio();
      stream = await navigator.mediaDevices.getDisplayMedia({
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
      });
      if (!isCurrent()) return 'cancelled';
      if (!stream.getAudioTracks().some(track => track.readyState === 'live')) return 'no-audio';
      await context.resume();
      if (!isCurrent()) return 'cancelled';

      const node = context.createMediaStreamSource(stream);
      node.connect(analyser);
      releaseSharedTab();
      sharedTab = {stream, node};
      for (const track of stream.getTracks()) {
        track.addEventListener('ended', () => {
          if (sharedTab?.stream === stream) stopTabAudio();
        }, {once: true});
      }

      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      releaseTrackUrl();
      onlineTrack = false;
      loadVersion++;
      sourceChanged({kind: 'tab', name: 'Shared tab audio'});
      return 'started';
    } catch (error) {
      if (isCurrent()) throw error;
      return 'cancelled';
    } finally {
      if (stream && sharedTab?.stream !== stream) stream.getTracks().forEach(track => track.stop());
    }
  }

  return {
    loadSource,
    loadTrack,
    togglePlayback,
    shareTabAudio,
    setVolume(value) {
      volume = value;
      gain?.gain.setTargetAtTime(value, context.currentTime, .025);
    },
    get hasSource() { return Boolean(trackUrl || sharedTab); },
    get onlineTrack() { return onlineTrack; },
    get sharingTab() { return Boolean(sharedTab); },
    get playing() { return Boolean(sharedTab || (!audio.paused && !audio.ended)); },
    get sampleRate() { return context?.sampleRate ?? 48000; },
    readFrequencyData(frequencies) {
      if (!analyser || !this.playing) return false;
      analyser.getFloatFrequencyData(frequencies);
      return true;
    }
  };
}
