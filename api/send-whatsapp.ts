export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { phones, message } = req.body;
    const apiKey = process.env.WASENDER_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: 'WASENDER_API_KEY missing' });
    }

    const host = 'https://wasenderapi.com';
    const path = '/api/send-message';
    const endpoint = `https://${host}${path}`;

    const phoneList = Array.isArray(phones) ? phones : [phones];
    const results = [];

    for (let i = 0; i < phoneList.length; i++) {
      let cleanPhone = String(phoneList[i]).replace(/\D/g, '');
      if (cleanPhone.length === 10) {
        cleanPhone = '91' + cleanPhone;
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: cleanPhone,
          text: message,
        }),
      });

      const data = await response.json();
      results.push({ phone: cleanPhone, status: data });

      if (i < phoneList.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }

    return res.status(200).json({ success: true, results });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to send message' });
  }
}
