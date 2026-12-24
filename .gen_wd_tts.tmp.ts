import { GoogleGenAI } from '@google/genai';
import fs from 'fs';

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const outDir = '/tmp/mg_xmas_videos';
fs.mkdirSync(outDir, { recursive: true });

const clips = [
  {
    name: 'wd_1',
    voice: 'Puck',
    style: 'Warm, cheerful, friendly holiday guide narrator',
    text: 'Merry Christmas from Maharaj Games! Here is your quick guide to withdrawing your winnings safely and fast. Open the Wallet tab at the bottom menu and tap Withdraw.'
  },
  {
    name: 'wd_2',
    voice: 'Puck',
    style: 'Clear, steady, helpful tutorial narrator',
    text: 'First, add and save your payout method. You can bind your Bank Account with IFSC code, your UPI ID, or your USDT TRC20 wallet address. Double check every detail carefully before locking it.'
  },
  {
    name: 'wd_3',
    voice: 'Puck',
    style: 'Clear, helpful, reassuring tutorial narrator',
    text: 'Make sure you have at least 100 rupees in approved deposits and your required wager is completed. Enter your withdrawal amount, starting from 200 rupees, or tap All to withdraw your full available balance.'
  },
  {
    name: 'wd_4',
    voice: 'Puck',
    style: 'Warm, cheerful holiday closing narrator',
    text: 'Tap Submit to place your withdrawal request. You can track its live status anytime under your Wallet History. Wishing you a joyful Merry Christmas and a wonderful day from Maharaj Games!'
  },
];

async function main() {
  for (const c of clips) {
    console.log('Generating TTS:', c.name);
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: c.text,
          annotations: [{ type: 'speech_metadata', style: c.style }],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ language: 'en-US', voice: c.voice }],
      },
      store: false,
    });
    const audio = interaction.output_audio;
    if (!audio?.data) throw new Error('No audio data for ' + c.name);
    fs.writeFileSync(`${outDir}/${c.name}.wav`, Buffer.from(audio.data, 'base64'));
    console.log('Saved', c.name + '.wav');
  }
}

main().catch((e) => { console.error(e?.message || e); process.exit(1); });
