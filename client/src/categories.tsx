export const categories = ["Music", "Comedy", "Arts", "Theatre", "Sports", "Technology", "Food & Drink", "Workshops", "Festivals", "Other"] as const;

export function CategoryOptions({ selected = "", filter = false }: { selected?: string; filter?: boolean }) {
  const known = categories.some((category) => category === selected);
  return <>
    <option value="" disabled={!filter}>{filter ? "All categories" : "Choose a category"}</option>
    {selected && !known && <option value={selected}>{selected}</option>}
    {categories.map((category) => <option key={category} value={category}>{category}</option>)}
  </>;
}
