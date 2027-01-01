declare module 'mespeak' {
  const speech: {
    loadConfig(config: unknown): void
    loadVoice(voice: unknown): void
    speak(text: string, options: { rawdata: true; speed: number; voice: string }): ArrayBuffer | null
  }
  export default speech
}
