import { ArrowUpRight, Clapperboard, Cpu, Drama, Mic, Music, Palette, PartyPopper, Shapes, Trophy, Utensils } from "lucide-react";
import { categories } from "./categories";

const categoryCard = {
  Music: { art: "music", icon: Music, description: "Live sets, concerts and nights worth turning up for." },
  Comedy: { art: "comedy", icon: Mic, description: "Stand-up, improv and big laughs in small rooms." },
  Arts: { art: "arts", icon: Palette, description: "Exhibitions, galleries and creative showcases." },
  Theatre: { art: "theatre", icon: Drama, description: "Plays, musicals and performances on stage." },
  Sports: { art: "sports", icon: Trophy, description: "Match days, tournaments and live competition." },
  Technology: { art: "tech", icon: Cpu, description: "Talks, conferences and ideas worth sharing." },
  "Food & Drink": { art: "food", icon: Utensils, description: "Tastings, food festivals and shared tables." },
  Workshops: { art: "workshops", icon: Clapperboard, description: "Hands-on sessions and new skills to take home." },
  Festivals: { art: "festivals", icon: PartyPopper, description: "Big line-ups, celebrations and days out." },
  Other: { art: "other", icon: Shapes, description: "Unexpected experiences outside the usual categories." },
} satisfies Record<(typeof categories)[number], { art: string; icon: typeof Music; description: string }>;

export function CategoryDirectory() {
  return <section className="category-directory" aria-labelledby="category-title">
    <div className="category-heading">
      <div><p className="eyebrow">Explore by category</p><h2 id="category-title">Find the right event for you.</h2>
        <p className="muted">Pick a category to see what’s coming up.</p></div>
      <span className="category-total">{categories.length} categories</span>
    </div>
    <div className="category-cards">
      {categories.map((category) => {
        const { art, icon: Icon, description } = categoryCard[category];
        return <a className="category-card" href={"#discover?category=" + encodeURIComponent(category)}
          key={category}>
          <div className="category-poster"><img src={"/art/" + art + ".svg"} alt="" loading="lazy" /><span className="poster-icon"><Icon size={23} /></span></div>
          <div className="category-card-copy"><div><h3>{category}</h3><p>{description}</p></div><span className="category-arrow"><ArrowUpRight size={21} /></span></div>
        </a>;
      })}
    </div>
  </section>;
}
