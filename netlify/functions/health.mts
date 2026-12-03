// Fungsi serverless Netlify untuk memeriksa kesiapan endpoint transkripsi AI.

export default async () => {
  return new Response(
    JSON.stringify({
      ok: true,
      mode: 'netlify',
      maxDirectBytes: 2500000,
      supportsChunked: false,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  );
};
