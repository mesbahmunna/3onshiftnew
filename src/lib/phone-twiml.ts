// Builds the instructions that connect a phone call to the existing phone voice system.
import { normaliseCallQuality } from "./call-quality";
import { RECORDING_NOTICE, greetingWithRecordingNotice } from "./call-recording-rules";
import { PHONE_AFTER_PATH, PHONE_RELAY_PATH, phoneGreeting, xmlEscape } from "./phone-rules";
import { VOICE_LANGUAGES, phoneVoiceFor, resolveVoiceConfig } from "./voice-config";

export type RelayRestaurant = {
  name: string;
  greeting: string;
  voice: string | null;
  call_quality: string | null;
};

/** The <Connect><ConversationRelay> block for one restaurant; also the fallback when the GPT Live bridge cannot be reached. */
export function conversationRelayConnect(host: string, restaurant: RelayRestaurant, options: { recordingNotice?: boolean } = {}): string {
  const voiceCfg = resolveVoiceConfig(restaurant.voice);
  // Economy calls use a lower-cost voice where one exists for the language; otherwise the usual voice stays.
  const callQuality = normaliseCallQuality(restaurant.call_quality);
  const mainVoice = phoneVoiceFor(voiceCfg.languageCode, voiceCfg.liveVoice, callQuality);
  const languageNodes = voiceCfg.autoSwitchLanguage
    ? VOICE_LANGUAGES.map((lang) => {
        const v =
          lang.code === voiceCfg.languageCode
            ? mainVoice
            : phoneVoiceFor(lang.code, lang.voices[0]!.id, callQuality);
        return `<Language code="${xmlEscape(lang.twilioLanguage)}" ttsProvider="${v.ttsProvider}" voice="${xmlEscape(v.voice)}" />`;
      }).join("")
    : "";
  return `<Connect action="${xmlEscape(`https://${host}${PHONE_AFTER_PATH}`)}"><ConversationRelay url="${xmlEscape(`wss://${host}${PHONE_RELAY_PATH}`)}" language="${xmlEscape(voiceCfg.twilioLanguage)}" ttsProvider="${mainVoice.ttsProvider}" voice="${xmlEscape(mainVoice.voice)}" welcomeGreeting="${xmlEscape(greetingWithRecordingNotice(phoneGreeting(restaurant.name, restaurant.greeting), options.recordingNotice === true))}">${languageNodes}</ConversationRelay></Connect>`;
}

/** The recording notice spoken before a call is passed to the direct AI connection, in the restaurant's own voice where it is English. */
export function recordingNoticeSay(restaurant: Pick<RelayRestaurant, "voice">): string {
  const voiceCfg = resolveVoiceConfig(restaurant.voice);
  const english = voiceCfg.languageCode.startsWith("en");
  const fallback = VOICE_LANGUAGES[0]!;
  const voice = english ? phoneVoiceFor(voiceCfg.languageCode, voiceCfg.liveVoice, "premium").voice : fallback.voices[0]!.twilioVoice;
  const language = english ? voiceCfg.twilioLanguage : fallback.twilioLanguage;
  return `<Say language="${xmlEscape(language)}" voice="${xmlEscape(`Google.${voice}`)}">${xmlEscape(RECORDING_NOTICE)}</Say>`;
}
