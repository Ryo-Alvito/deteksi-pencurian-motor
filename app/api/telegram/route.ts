import { connection } from 'next/server';

export async function GET() {
  await connection();
  const configured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim(),
  );
  return Response.json({ configured });
}

export async function POST(request: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    return Response.json(
      {
        ok: false,
        error: 'TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID belum dikonfigurasi di environment server.',
      },
      { status: 400 },
    );
  }

  let body: { message?: unknown; imageBase64?: unknown };
  try {
    body = (await request.json()) as { message?: unknown; imageBase64?: unknown };
  } catch {
    return Response.json({ ok: false, error: 'Payload JSON tidak valid.' }, { status: 400 });
  }

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) {
    return Response.json({ ok: false, error: 'Field message wajib diisi.' }, { status: 400 });
  }

  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';

  try {
    let telegramRes: Response;

    if (imageBase64) {
      const rawBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const buffer = Buffer.from(rawBase64, 'base64');
      const formData = new FormData();
      formData.append('chat_id', chatId);
      formData.append('caption', message.slice(0, 1024));
      formData.append('photo', new Blob([buffer], { type: 'image/jpeg' }), 'snapshot.jpg');

      telegramRes = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: formData,
      });
    } else {
      telegramRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: message }),
      });
    }

    const payload = (await telegramRes.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
    };

    if (!telegramRes.ok || payload.ok === false) {
      return Response.json(
        { ok: false, error: payload.description || `Telegram HTTP ${telegramRes.status}` },
        { status: 502 },
      );
    }

    return Response.json({ ok: true });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Gagal menghubungi Telegram API.';
    return Response.json({ ok: false, error: detail }, { status: 502 });
  }
}
