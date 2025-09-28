export const dynamic = "force-dynamic";

type Phone = {
  id: string;
  name: string;
  number: string;
  type: string;
  status: string;
  created_at: number;
};

async function getPhones(): Promise<Phone[]> {
  const res = await fetch("http://localhost:3000/api/phones", { cache: "no-store" });
  if (!res.ok) return [];
  return res.json();
}

export default async function PhonesPage() {
  const phones = await getPhones();
  return (
    <main style={{ padding: 24, fontFamily: "ui-sans-serif, system-ui" }}>
      <h1 style={{ fontSize: 22, marginBottom: 12 }}>Phones</h1>
      <p style={{ marginBottom: 16 }}>Total: {phones.length}</p>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr>
            <th style={{ textAlign: "left", borderBottom: "1px solid #ddd", padding: 8 }}>Name</th>
            <th style={{ textAlign: "left", borderBottom: "1px solid #ddd", padding: 8 }}>Number</th>
            <th style={{ textAlign: "left", borderBottom: "1px solid #ddd", padding: 8 }}>Status</th>
            <th style={{ textAlign: "left", borderBottom: "1px solid #ddd", padding: 8 }}>ID</th>
          </tr>
        </thead>
        <tbody>
          {phones.map(p => (
            <tr key={p.id}>
              <td style={{ borderBottom: "1px solid #eee", padding: 8 }}>{p.name}</td>
              <td style={{ borderBottom: "1px solid #eee", padding: 8 }}>{p.number}</td>
              <td style={{ borderBottom: "1px solid #eee", padding: 8 }}>{p.status}</td>
              <td style={{ borderBottom: "1px solid #eee", padding: 8, fontFamily: "monospace" }}>{p.id}</td>
            </tr>
          ))}
          {phones.length === 0 && (
            <tr><td colSpan={4} style={{ padding: 16, color: "#666" }}>No phones yet.</td></tr>
          )}
        </tbody>
      </table>
    </main>
  );
}
