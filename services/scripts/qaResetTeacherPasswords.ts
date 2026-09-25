const supabaseUrl = process.env.SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const TEACHERS: { id: string; email: string }[] = [
  { id: '26e003c5-0f33-4160-99e5-b369670169fb', email: 'teacher2@srcc.example' }, // Rahul Verma
  { id: '60109e9b-a831-4a48-b693-6cda3202ae61', email: '0x0is1@protonmail.com' }, // surya
];

const QA_PASSWORD = 'QaTest12345!';

async function main() {
  for (const t of TEACHERS) {
    const res = await fetch(`${supabaseUrl}/auth/v1/admin/users/${t.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({ password: QA_PASSWORD }),
    });
    const json = await res.json();
    console.log(t.email, res.status, json.id ? 'OK' : JSON.stringify(json));
  }
}
main();
