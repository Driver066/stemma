// This chunk (including both voice dictionaries) is only loaded on systems
// without a matching local voice. No card text goes to a network service.
import speech from 'mespeak'
import config from 'mespeak/src/mespeak_config.json'
import english from 'mespeak/voices/en/en-us.json'
import chinese from 'mespeak/voices/zh.json'

self.onmessage = ({ data }: MessageEvent<{ term: string; chinese: boolean }>) => {
  speech.loadConfig(config)
  speech.loadVoice(data.chinese ? chinese : english)
  self.postMessage(speech.speak(data.term, { rawdata: true, speed: 145, voice: data.chinese ? 'zh' : 'en/en-us' }))
}
