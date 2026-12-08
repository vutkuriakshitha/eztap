// Star rating, rounded to the nearest whole star.
export function Stars({ value, size = '1rem' }) {
  const full = Math.round(value || 0);
  return (
    <span className="stars" style={{ fontSize: size }} aria-label={`${value ? value.toFixed(1) : 'No'} out of 5`}>
      {'★'.repeat(full)}<span className="stars-off">{'★'.repeat(5 - full)}</span>
    </span>
  );
}
