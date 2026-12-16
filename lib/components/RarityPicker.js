import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import { BUDDY_DATA, RARITY_COLORS, RARITY_LABELS } from "../sprite-utils.js";

const h = React.createElement;

const WEIGHTS = BUDDY_DATA.rarityWeights;
const BAR_WIDTH = Math.max(...Object.values(WEIGHTS).map((w) => Math.ceil(w / 3)));
const STAR_WIDTH = Math.max(...Object.values(RARITY_LABELS).map((l) => l.length));

export function RarityPicker({ onSelect, onBack }) {
  const [selected, setSelected] = useState(0);
  const rarities = BUDDY_DATA.rarities;

  useInput((input, key) => {
    if (key.leftArrow) setSelected((s) => Math.max(0, s - 1));
    if (key.rightArrow) setSelected((s) => Math.min(rarities.length - 1, s + 1));
    if (key.upArrow) setSelected((s) => Math.max(0, s - 1));
    if (key.downArrow) setSelected((s) => Math.min(rarities.length - 1, s + 1));
    if (key.return) onSelect(rarities[selected]);
    if (key.escape) onBack();
  });

  return h(
    Box,
    { flexDirection: "column", alignItems: "center", paddingTop: 1 },
    h(Text, { bold: true, color: "cyan" }, "✦ Pick Rarity ✦"),
    h(Box, { marginTop: 1 }),
    h(
      Box,
      // Rows are left-aligned with fixed-width cells so stars, bars and
      // percentages line up; the parent only centres the block as a whole.
      { flexDirection: "column", gap: 0, alignItems: "flex-start" },
      ...rarities.map((rarity, i) => {
        const isSelected = i === selected;
        const color = RARITY_COLORS[rarity];
        const weight = WEIGHTS[rarity];
        const bar = "█".repeat(Math.ceil(weight / 3)).padEnd(BAR_WIDTH, " ");
        const stars = RARITY_LABELS[rarity].padEnd(STAR_WIDTH, " ");
        const pointer = isSelected ? "▸ " : "  ";

        return h(
          Box,
          { key: rarity, flexDirection: "row", gap: 1 },
          h(Text, { color: isSelected ? color : "gray", bold: isSelected }, pointer),
          h(
            Text,
            {
              color: isSelected ? color : "gray",
              bold: isSelected,
              inverse: isSelected,
            },
            ` ${rarity.toUpperCase().padEnd(10)} `,
          ),
          h(Text, { color, dimColor: !isSelected }, ` ${stars} `),
          h(Text, { color: isSelected ? color : "gray" }, bar),
          h(Text, { color: "gray" }, `${String(weight).padStart(3)}%`),
        );
      }),
    ),
    h(Box, { marginTop: 1 }),
    h(
      Text,
      { color: "gray" },
      "↑ ↓ Navigate  │  Enter Select  │  Esc Back",
    ),
  );
}
