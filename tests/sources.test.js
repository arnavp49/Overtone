import assert from 'node:assert/strict';
import test from 'node:test';
import {parseAudioSource} from '../src/sources.js';

test('normalizes YouTube share links and retains the playback position', () => {
  assert.deepEqual(parseAudioSource('youtu.be/M7lc1UVf-VE?t=41&si=tracking'), {
    kind: 'youtube',
    url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE&t=41'
  });
  assert.equal(parseAudioSource('https://www.youtube.com/shorts/M7lc1UVf-VE').url,
    'https://www.youtube.com/watch?v=M7lc1UVf-VE');
  assert.equal(parseAudioSource('https://music.youtube.com/watch?v=M7lc1UVf-VE&list=PL_example').url,
    'https://music.youtube.com/watch?v=M7lc1UVf-VE&list=PL_example');
});

test('accepts direct audio URLs without misidentifying lookalike domains', () => {
  assert.deepEqual(parseAudioSource('https://example.org/audio/song.wav?token=test'), {
    kind: 'online',
    url: 'https://example.org/audio/song.wav?token=test',
    name: 'song.wav'
  });
  assert.equal(parseAudioSource('https://youtube.com.example.org/test.wav').kind, 'online');
});

test('rejects local URLs, credentials and YouTube channel links', () => {
  for (const input of [
    'file:///C:/music.wav', 'https://user:password@example.org/song.wav', 'bad input',
    'https://www.youtube.com/@example'
  ]) assert.ok(parseAudioSource(input).error, input);
});
