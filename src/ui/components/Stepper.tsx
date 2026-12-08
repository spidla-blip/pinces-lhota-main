export function Stepper(props: { value: number; onChange: (v: number) => void; label: string; max?: number }) {
  const set = (v: number) => props.onChange(Math.max(0, Math.min(props.max ?? 99, v)));
  return (
    <div className="stp">
      <button type="button" onClick={() => set(props.value - 1)} aria-label={`${props.label}, snížit`}>
        −
      </button>
      <input
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={props.label}
        value={props.value === 0 ? '' : String(props.value)}
        placeholder="0"
        onFocus={(e) => e.target.select()}
        onChange={(e) => set(Number(e.target.value.replace(/\D/g, '') || 0))}
      />
      <button type="button" onClick={() => set(props.value + 1)} aria-label={`${props.label}, zvýšit`}>
        +
      </button>
    </div>
  );
}
