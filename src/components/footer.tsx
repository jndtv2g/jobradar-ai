const OWNER = 'Noah Vitug';

export function Footer() {
  const year = new Date().toLocaleDateString('en', { timeZone: 'Asia/Manila', year: 'numeric' });
  return <footer className="footer"><p>© {year} {OWNER}. All rights reserved.</p><p>JobRadar is owned and operated by {OWNER}. Job listings belong to their original publishers.</p></footer>;
}
