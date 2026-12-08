// The trust signals, in one place so every page shows them the same way.
//   ★ Trusted           approved by an EZTAP admin (phone + proof of work)
//   🪪 ID checked        government ID + selfie reviewed by an admin
//   📱 Phone verified    SMS code confirmed by Firebase
//   ✔ Verified          Google or email verified
//   🤝 Community trusted 2+ vouches from customers who hired them (1 vouch shows as "1 vouch")
export default function Badges({ trusted, idChecked, phoneVerified, verified, vouchCount = 0, suspended, showUnverified = false }) {
  if (suspended) return <span className="badge suspended-b">⛔ Suspended</span>;
  return (
    <>
      {trusted && <span className="badge trusted-b">★ Trusted</span>}
      {idChecked && <span className="badge id-b">🪪 ID checked</span>}
      {phoneVerified && <span className="badge phone-b">📱 Phone verified</span>}
      {verified && <span className="badge verified-b">✔ Verified</span>}
      {!verified && showUnverified && <span className="badge unverified-b">Not verified</span>}
      {vouchCount >= 2 && <span className="badge community-b">🤝 Community trusted · {vouchCount}</span>}
      {vouchCount === 1 && <span className="badge community-b">🤝 1 vouch</span>}
    </>
  );
}

// Used to sort applicants: most trusted first.
export function trustScore({ trusted, idChecked, phoneVerified, verified, vouchCount = 0, suspended }) {
  if (suspended) return -1;
  return (trusted ? 8 : 0) + (idChecked ? 4 : 0) + (vouchCount >= 2 ? 2 : 0) + (phoneVerified ? 1 : 0) + (verified ? 1 : 0);
}
