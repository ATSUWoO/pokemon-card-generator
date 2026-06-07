import { NextResponse } from 'next/server';
import OpenAI, { toFile } from 'openai';
import type { CardData, Rarity } from '../../types';

const RARITY_DESCRIPTIONS: Record<Rarity, string> = {
  ノーマル: 'ノーマルカードで、シンプルで落ち着いた配色の背景にしてください。',
  レア: 'レアカードで、銀色のホイル加工とシンプルな光の演出を背景にしてください。',
  スーパーレア: 'スーパーレアカードで、人物が大きく描かれたダイナミックな構図と煌びやかな光の演出を背景にしてください。',
  ウルトラレア: 'ウルトラレアカードで、人物の背景は炎や爆発をイメージした特別仕様にしてください。',
};

function buildPrompt(card: CardData): string {
  const move2Section = card.move2.name
    ? `\n技２名前：${card.move2.name}\n技２コスト：${card.move2.cost}\n技２ダメージ：${card.move2.damage}\n技２効果：${card.move2.effect || 'なし'}`
    : '';

  return `アップロードされた写真は、そのままなにも変えずに使ってください。

イメージは${RARITY_DESCRIPTIONS[card.rarity]}

この人物を最近のポケモンカード風にした画像を生成してください。

アスペクト比は横63× 縦88（例：716×1000ピクセル）

【カード仕様】
カード名：${card.name}
HP：${card.hp}
タイプ：${card.type}
じゃくてん：${card.weakness}
ていこうりょく：${card.resistance}
にげる：${card.retreat}
${card.stage}

技１名前：${card.move1.name}
技１コスト：${card.move1.cost}
技１ダメージ：${card.move1.damage}
技１効果：${card.move1.effect || 'なし'}${move2Section}`;
}

export async function POST(request: Request) {
  try {
    const { imageBase64, mimeType, cardData, count } = await request.json() as {
      imageBase64: string;
      mimeType: string;
      cardData: CardData;
      count?: number;
    };
    const n = Math.min(Math.max(count ?? 1, 1), 4);

    if (!imageBase64 || !cardData) {
      return NextResponse.json({ error: '画像とカードデータが必要です' }, { status: 400 });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'OPENAI_API_KEY が設定されていません' }, { status: 500 });
    }

    const openai = new OpenAI({ apiKey });
    const prompt = buildPrompt(cardData);

    const buffer = Buffer.from(imageBase64, 'base64');
    const ext = mimeType === 'image/png' ? 'photo.png' : 'photo.jpg';
    const imageFile = await toFile(buffer, ext, { type: mimeType || 'image/jpeg' });

    const response = await openai.images.edit({
      model: 'gpt-image-1',
      image: imageFile,
      prompt,
      n,
      size: '1024x1536',
    });

    const results = response.data ?? [];
    if (results.length === 0) {
      return NextResponse.json({ error: '画像データが返されませんでした' }, { status: 500 });
    }
    return NextResponse.json({
      images: results.map((r) => ({ b64: r.b64_json ?? null, imageUrl: r.url ?? null })),
    });
  } catch (err) {
    console.error('OpenAI API error:', err);
    const message = err instanceof Error ? err.message : '生成に失敗しました';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
