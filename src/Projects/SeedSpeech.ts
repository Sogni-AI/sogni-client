import type RestClient from '../lib/RestClient.js';
import type { ApiResponse } from '../ApiClient/index.js';

export interface PrivateSpeechVoice {
  id: string;
  name: string;
  state: 'registering' | 'ready' | 'activating' | 'active' | 'unavailable';
  previewUrl?: string;
}
export interface SeedVoicePage {
  voices: PrivateSpeechVoice[];
  next: string | null;
  languages: { id: number; name: string; transcriptRequired: boolean }[];
}
export interface SpeechDictionary { revision: number; tone: string[] }
export interface LiveSpeechAudio {
  projectId: string;
  jobId: string;
  sequence: number;
  /** Base64-encoded mono, signed 16-bit little-endian PCM. */
  pcm: string;
  sampleRate: number;
}
const root = '/v1/seed-speech';
const voicePath = (id: string) => root + '/voices/' + encodeURIComponent(id);

/** Manage the authenticated artist's Seed speech library. */
export default class SeedSpeech {
  constructor(private readonly rest: RestClient) {}
  async voices(after?: string) {
    return (await this.rest.get<ApiResponse<SeedVoicePage>>(root + '/voices', after ? { after } : {})).data;
  }
  async voice(id: string) {
    return (await this.rest.get<ApiResponse<PrivateSpeechVoice>>(voicePath(id))).data;
  }
  /** Use a fresh UUID for each recording. Retry the same enrollment with the same ID. */
  async enroll(id: string, input: {
    name: string; audio: string; format: 'wav' | 'mp3' | 'ogg' | 'm4a' | 'aac' | 'pcm';
    language: number; transcript?: string; rightsConfirmed: boolean;
  }) {
    return (await this.rest.post<ApiResponse<PrivateSpeechVoice>>(voicePath(id), input)).data;
  }
  async rename(id: string, name: string) {
    return (await this.rest.post<ApiResponse<PrivateSpeechVoice>>(voicePath(id) + '/name', { name })).data;
  }
  async remove(id: string) { await this.rest.delete(voicePath(id)); }
  async dictionary() {
    return (await this.rest.get<ApiResponse<SpeechDictionary>>(root + '/dictionary')).data;
  }
  async saveDictionary(tone: string[], revision: number) {
    return (await this.rest.post<ApiResponse<SpeechDictionary>>(root + '/dictionary', { tone, revision })).data;
  }
}
