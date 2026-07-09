import dotenv from 'dotenv';
dotenv.config();

const SECRET_KEY = process.env.PAYMONGO_SECRET_KEY;
const BASE_URL = 'https://api.paymongo.com/v1';

function authHeader() {
  // PayMongo uses HTTP Basic Auth with your secret key as the username and
  // an empty password -- this must only ever run server-side.
  return 'Basic ' + Buffer.from(`${SECRET_KEY}:`).toString('base64');
}

export async function paymongoRequest(method, path, attributes) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader(),
    },
    body: attributes ? JSON.stringify({ data: { attributes } }) : undefined,
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.errors?.[0]?.detail || `PayMongo request failed (${res.status})`);
  }
  return json.data;
}
