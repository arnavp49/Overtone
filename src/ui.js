import {makeDemo} from './demo.js';
import {parseAudioSource} from './sources.js';

const idleDelay = 3300;

function timeLabel(seconds) {
  if (!Number.isFinite(seconds)) return '0:00';
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

export function bindControls(audio, player, rebuildSpectrum) {
  const byId = id => document.getElementById(id);
  const visualizer = byId('visualizer');
  const settings = document.querySelector('.controls details');
  const seekRow = document.querySelector('.seek');
  const seek = byId('seek');
  const play = byId('play');
  const mic = byId('mic');
  const track = byId('track');
  const status = byId('status');
  const view = byId('view');
  const fileInput = byId('file');
  const volume = byId('volume');
  const volumeToggle = byId('volume-toggle');
  const volumePanel = byId('volume-panel');
  const onlineDialog = byId('online-dialog');
  const onlineUrl = byId('online-url');
  const onlineError = byId('online-error');
  const shareTab = byId('share-tab');
  const shareHelp = byId('share-help');
  const defaultShareHelp = shareHelp.textContent;
  const youtubeLink = byId('youtube-link');
  const supportsSharing = Boolean(navigator.mediaDevices?.getDisplayMedia);
  const swatches = [...document.querySelectorAll('[data-color]')];
  const palette = swatches.map(button => rgb(button.style.getPropertyValue('--swatch')));
  const palettePicker = byId('palette-picker');
  const hsvInputs = ['hue', 'saturation', 'value'].map(byId);
  const sensitivity = byId('sensitivity');
  const rise = byId('rise');
  const fall = byId('fall');
  const colorRise = byId('color-rise');
  const colorFall = byId('color-fall');
  const mapping = byId('mapping');
  const pulseBand = byId('pulse-band');
  const waterfallControls = byId('waterfall-controls');
  const waterfallView = byId('waterfall-view');
  const waterfallOrbit = {yaw: 0, pitch: 0, zoom: 1};
  let orbitDrag;
  let suppressContextMenuUntil = 0;
  const canvas = byId('spectrum');
  const layoutButtons = [...document.querySelectorAll('[data-layout]')];
  let selectedColor = -1;
  let layout = 'ring';
  let immersive = false;
  let uiHidden = false;
  let onlineDialogVersion = 0;
  let idleTimer, demoBlob;

  function setStatus(message, error = false) {
    status.textContent = message;
    status.dataset.error = String(error);
  }

  function updateTime() {
    byId('time').textContent = timeLabel(audio.currentTime);
    byId('duration').textContent = audio.duration === Infinity ? 'Live' : timeLabel(audio.duration);
    seek.max = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 1;
    seek.value = audio.currentTime;
  }

  function revealControls() {
    visualizer.classList.remove('idle');
    clearTimeout(idleTimer);
    if (!player.playing || immersive || settings.open || onlineDialog.open) return;
    idleTimer = setTimeout(() => {
      if (!document.querySelector('.controls:hover, .transport:hover, .controls :focus-visible, .transport :focus-visible')) {
        visualizer.classList.add('idle');
      }
    }, idleDelay);
  }

  function setVolumePanel(open) {
    volumePanel.hidden = !open;
    volumeToggle.setAttribute('aria-expanded', String(open));
  }

  function showSource({kind, name, stopped}) {
    const microphone = kind === 'mic';
    const sharing = kind === 'tab' || microphone;
    const empty = kind === 'empty';
    seekRow.hidden = sharing;
    volumeToggle.disabled = sharing;
    play.disabled = empty;
    play.textContent = microphone ? 'Stop mic' : sharing ? 'Stop sharing' : 'Play';
    mic.setAttribute('aria-pressed', String(microphone));
    track.textContent = name;
    seek.disabled = true;
    if (sharing) setVolumePanel(false);
    updateTime();
    if (microphone) setStatus('Microphone active');
    else if (sharing) setStatus('Volume is controlled in the source tab');
    else if (empty) setStatus(stopped === 'mic' ? 'Microphone stopped' : 'Tab sharing stopped');
    else setStatus(kind === 'online' ? 'Connecting to audio' : 'Loading audio');
    revealControls();
  }

  byId('open').onclick = () => fileInput.click();
  fileInput.onchange = () => {
    const [file] = fileInput.files;
    if (file) player.loadTrack(file, file.name, false);
    fileInput.value = '';
  };
  byId('demo').onclick = () => {
    demoBlob ??= makeDemo();
    player.loadTrack(demoBlob, 'Night Signal', true);
  };
  mic.onclick = async () => {
    if (player.liveSource === 'mic') {
      player.stopLiveInput();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('Microphone access needs HTTPS or localhost.', true);
      return;
    }
    mic.disabled = true;
    setStatus('Waiting for microphone permission');
    revealControls();
    try {
      if (await player.startMicrophone() === 'no-audio') setStatus('No microphone audio is available.', true);
    } catch (error) {
      if (error.name === 'NotAllowedError') setStatus('Microphone permission was denied.', true);
      else if (error.name === 'NotFoundError') setStatus('No microphone was found.', true);
      else setStatus('Could not start the microphone.', true);
    } finally {
      mic.disabled = false;
      revealControls();
    }
  };
  play.onclick = player.togglePlayback;
  byId('rebuild').onclick = rebuildSpectrum;
  volumeToggle.onclick = () => setVolumePanel(volumePanel.hidden);
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.volume')) setVolumePanel(false);
  });
  volume.oninput = () => player.setVolume(Number(volume.value));
  seek.oninput = () => {
    if (Number.isFinite(audio.duration)) audio.currentTime = Number(seek.value);
  };

  audio.addEventListener('durationchange', () => {
    seek.disabled = !Number.isFinite(audio.duration) || audio.duration <= 0;
    updateTime();
  });
  audio.addEventListener('timeupdate', updateTime);
  audio.addEventListener('playing', () => {
    if (player.liveSource) return;
    play.textContent = 'Pause';
    setStatus(player.onlineTrack ? 'Playing online audio' : audio.loop ? 'Built-in synth loop' : 'Playing local audio');
    revealControls();
  });
  audio.addEventListener('pause', () => {
    if (player.liveSource) return;
    play.textContent = 'Play';
    revealControls();
    if (audio.readyState >= 2) setStatus(audio.ended ? 'Track ended' : 'Paused');
  });
  audio.addEventListener('ended', () => {
    if (!player.liveSource) setStatus('Track ended');
  });
  audio.addEventListener('error', () => {
    if (player.liveSource || !player.hasSource) return;
    play.disabled = true;
    seek.disabled = true;
    setStatus(player.onlineTrack
      ? 'Could not play this link. Try a direct audio URL or share a tab.'
      : 'This file could not be played. Try an MP3, WAV or Ogg file.', true);
    revealControls();
  });

  if (!supportsSharing) {
    shareTab.disabled = true;
    shareHelp.textContent = 'Tab sharing needs a browser with tab audio capture, such as desktop Edge or Chrome.';
  }

  byId('online').onclick = () => {
    onlineDialogVersion++;
    onlineError.textContent = '';
    youtubeLink.hidden = true;
    shareTab.textContent = 'Share a tab';
    if (supportsSharing) shareHelp.textContent = defaultShareHelp;
    onlineDialog.showModal();
    revealControls();
  };
  byId('close-online').onclick = () => onlineDialog.close();
  onlineDialog.addEventListener('close', revealControls);
  byId('online-form').onsubmit = event => {
    event.preventDefault();
    const source = parseAudioSource(onlineUrl.value);
    if (source.error) {
      onlineError.textContent = source.error;
      return;
    }
    if (source.kind === 'youtube') {
      onlineError.textContent = '';
      youtubeLink.href = source.url;
      youtubeLink.hidden = false;
      youtubeLink.click();
      if (supportsSharing) {
        shareHelp.textContent = 'Start playback in YouTube, then return here. Choose the YouTube tab and enable Share tab audio.';
        shareTab.textContent = 'Share YouTube tab';
        shareTab.focus();
      }
      return;
    }
    onlineDialog.close();
    player.loadSource(source.url, source.name, false, true);
  };

  shareTab.onclick = async () => {
    const dialogVersion = onlineDialogVersion;
    const isCurrent = () => onlineDialog.open && dialogVersion === onlineDialogVersion;
    shareTab.disabled = true;
    onlineError.textContent = '';
    try {
      const result = await player.shareTabAudio(isCurrent);
      if (!isCurrent()) return;
      if (result === 'started') onlineDialog.close();
      if (result === 'no-audio') onlineError.textContent = 'Choose a browser tab and enable Share tab audio.';
    } catch (error) {
      if (isCurrent()) {
        onlineError.textContent = error.name === 'NotAllowedError'
          ? 'No tab was shared. Select a tab to try again.'
          : 'Tab sharing is unavailable here. Try desktop Edge or Chrome.';
      }
    } finally {
      shareTab.disabled = false;
    }
  };

  document.addEventListener('pointermove', revealControls, {passive: true});
  document.addEventListener('pointerdown', revealControls, {passive: true});
  visualizer.addEventListener('pointerleave', revealControls);
  visualizer.addEventListener('focusin', revealControls);
  visualizer.addEventListener('focusout', revealControls);
  settings.addEventListener('toggle', revealControls);

  function setImmersive(enabled) {
    immersive = enabled;
    visualizer.classList.toggle('immersive', enabled);
    if (enabled) setVolumePanel(false);
    revealControls();
    view.setAttribute('aria-pressed', String(enabled));
  }
  function setUiHidden(hidden) {
    uiHidden = hidden;
    visualizer.classList.toggle('ui-hidden', hidden);
    if (hidden) setVolumePanel(false);
    revealControls();
  }
  function toggleFullscreen() {
    if (!document.fullscreenEnabled) return;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen().catch(() => {});
  }
  function setLayout(nextLayout, nextWaterfallView) {
    const button = layoutButtons.find(item => item.dataset.layout === nextLayout);
    if (!button) return;
    layout = nextLayout;
    if (nextLayout === 'waterfall' && nextWaterfallView && waterfallView.value !== nextWaterfallView) {
      waterfallView.value = nextWaterfallView;
      resetWaterfallView();
    }
    const waterfallActive = layout === 'waterfall';
    waterfallControls.hidden = !waterfallActive;
    canvas.classList.toggle('waterfall-interactive', waterfallActive);
    if (!waterfallActive) endOrbitDrag();
    if (waterfallActive) canvas.tabIndex = 0;
    else canvas.removeAttribute('tabindex');
    canvas.setAttribute('aria-label', waterfallActive
      ? 'Three-dimensional spectrogram showing four seconds of audio. Right-drag or use arrow keys to rotate, scroll or press plus and minus to zoom.'
      : 'Audio spectrum from low to high frequencies');
    layoutButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  }
  view.onclick = () => setImmersive(!immersive);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (uiHidden) setUiHidden(false);
      if (immersive) setImmersive(false);
      if (!volumePanel.hidden) {
        setVolumePanel(false);
        volumeToggle.focus();
      } else if (settings.open && selectedColor >= 0) {
        const swatch = swatches[selectedColor];
        selectColor(-1);
        swatch.focus();
      }
      revealControls();
      return;
    }
    if (onlineDialog.open || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input, textarea, select')) return;

    const key = event.key.toLowerCase();
    if (event.code === 'Space' || event.key === ' ') {
      event.preventDefault();
      if (player.hasSource) player.togglePlayback();
      else byId('demo').click();
      revealControls();
      return;
    }
    if (key === 'f') {
      event.preventDefault();
      toggleFullscreen();
      return;
    }
    if (key === 'h') {
      event.preventDefault();
      setUiHidden(!uiHidden);
      return;
    }
    const modeShortcuts = {
      '1': ['ring'],
      '2': ['bars'],
      '3': ['waterfall', 'spectrogram'],
      '4': ['waterfall', 'terrain']
    };
    const mode = modeShortcuts[event.key];
    if (mode) {
      event.preventDefault();
      setLayout(...mode);
      revealControls();
      return;
    }
    revealControls();
  });

  let dragDepth = 0;
  window.addEventListener('dragenter', event => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    dragDepth++;
    visualizer.classList.add('drag-over');
  });
  window.addEventListener('dragover', event => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', event => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) visualizer.classList.remove('drag-over');
  });
  window.addEventListener('drop', event => {
    if (!event.dataTransfer?.files?.length) return;
    event.preventDefault();
    dragDepth = 0;
    visualizer.classList.remove('drag-over');
    const [file] = event.dataTransfer.files;
    if (file) player.loadTrack(file, file.name, false);
  });

  function rotateWaterfall(horizontal, vertical) {
    waterfallOrbit.yaw = (waterfallOrbit.yaw + horizontal) % (Math.PI * 2);
    waterfallOrbit.pitch = Math.max(-.32, Math.min(1.08, waterfallOrbit.pitch + vertical));
  }

  function zoomWaterfall(factor) {
    waterfallOrbit.zoom = Math.max(.45, Math.min(3.5, waterfallOrbit.zoom * factor));
  }

  function resetWaterfallView() {
    waterfallOrbit.yaw = 0;
    waterfallOrbit.pitch = 0;
    waterfallOrbit.zoom = 1;
  }

  function endOrbitDrag() {
    if (!orbitDrag) return;
    orbitDrag = undefined;
    canvas.classList.remove('dragging');
    suppressContextMenuUntil = performance.now() + 250;
  }

  waterfallView.onchange = resetWaterfallView;
  byId('reset-waterfall-view').onclick = resetWaterfallView;
  window.addEventListener('contextmenu', event => {
    if (layout !== 'waterfall') return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input, textarea, select, dialog')) return;
    if (orbitDrag || performance.now() < suppressContextMenuUntil || target?.closest('#visualizer')) {
      event.preventDefault();
    }
  }, {capture: true});
  canvas.addEventListener('pointerdown', event => {
    if (layout !== 'waterfall' || event.button !== 2) return;
    event.preventDefault();
    orbitDrag = {id: event.pointerId, x: event.clientX, y: event.clientY};
    canvas.classList.add('dragging');
    try { canvas.setPointerCapture(event.pointerId); } catch {}
    canvas.focus({preventScroll: true});
  });
  canvas.addEventListener('pointermove', event => {
    if (orbitDrag?.id !== event.pointerId) return;
    if ((event.buttons & 2) === 0) {
      endOrbitDrag();
      return;
    }
    rotateWaterfall((event.clientX - orbitDrag.x) * .007, (event.clientY - orbitDrag.y) * .006);
    orbitDrag.x = event.clientX;
    orbitDrag.y = event.clientY;
  });
  for (const endEvent of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(endEvent, event => {
      if (orbitDrag?.id === event.pointerId) endOrbitDrag();
    });
  }
  canvas.addEventListener('wheel', event => {
    if (layout !== 'waterfall') return;
    event.preventDefault();
    const delta = event.deltaMode === 1 ? event.deltaY * 18 : event.deltaMode === 2 ? event.deltaY * 120 : event.deltaY;
    zoomWaterfall(Math.exp(-delta * .0014));
  }, {passive: false});
  canvas.addEventListener('keydown', event => {
    if (layout !== 'waterfall') return;
    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      zoomWaterfall(1.12);
      return;
    }
    if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      zoomWaterfall(1 / 1.12);
      return;
    }
    const steps = {ArrowLeft: [-.14, 0], ArrowRight: [.14, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1]};
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    rotateWaterfall(...step);
  });

  layoutButtons.forEach(button => {
    button.onclick = () => setLayout(button.dataset.layout);
  });

  function rgb(hex) {
    return [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
  }

  function rgbToHsv(color) {
    const [red, green, blue] = color.map(channel => channel / 255);
    const max = Math.max(red, green, blue);
    const delta = max - Math.min(red, green, blue);
    let hue = 0;
    if (delta) {
      if (max === red) hue = (green - blue) / delta;
      else if (max === green) hue = 2 + (blue - red) / delta;
      else hue = 4 + (red - green) / delta;
    }
    return [Math.round((hue * 60 + 360) % 360) % 360, max ? Math.round(delta / max * 100) : 0, Math.round(max * 100)];
  }

  function hsvToRgb(hue, saturation, value) {
    const s = saturation / 100;
    const v = value / 100;
    return [5, 3, 1].map(offset => {
      const position = (offset + hue / 60) % 6;
      const chroma = Math.max(0, Math.min(position, 4 - position, 1));
      return Math.round(255 * v * (1 - s * chroma));
    });
  }

  function updateColorLabels() {
    for (const input of hsvInputs) {
      const label = input.value + (input.id === 'hue' ? '°' : '%');
      byId(input.id + '-value').textContent = label;
      input.setAttribute('aria-valuetext', label);
    }
  }

  function selectColor(index) {
    selectedColor = index;
    swatches.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    palettePicker.hidden = index < 0;
    if (palettePicker.hidden) return;
    byId('palette-title').textContent = 'Edit ' + swatches[index].textContent.toLowerCase() + ' color';
    const hsv = rgbToHsv(palette[index]);
    hsvInputs.forEach((input, i) => { input.value = hsv[i]; });
    updateColorLabels();
    palettePicker.scrollIntoView({block: 'nearest'});
  }

  swatches.forEach((button, i) => {
    button.onclick = () => selectColor(selectedColor === i ? -1 : i);
  });
  hsvInputs.forEach(input => {
    input.oninput = () => {
      if (selectedColor < 0) return;
      palette[selectedColor] = hsvToRgb(...hsvInputs.map(control => Number(control.value)));
      swatches[selectedColor].style.setProperty('--swatch', 'rgb(' + palette[selectedColor].join(',') + ')');
      updateColorLabels();
    };
  });

  return {
    showSource,
    setStatus,
    readSettings() {
      return {
        layout, immersive, palette, waterfallOrbit, waterfallView: waterfallView.value,
        sensitivity: Number(sensitivity.value),
        rise: Number(rise.value),
        fall: Number(fall.value),
        colorRise: Number(colorRise.value),
        colorFall: Number(colorFall.value),
        mode: mapping.value,
        pulseBand: pulseBand.value
      };
    }
  };
}
