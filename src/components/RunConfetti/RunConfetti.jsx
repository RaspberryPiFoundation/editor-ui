import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import "../../assets/stylesheets/RunConfetti.scss?inline";

export const CONFETTI_DURATION_MS = 20000;
const PIECE_COUNT = 150;
const COLOURS = ["raspberry", "yellow", "teal", "orange", "purple", "blue"];

const random = (min, max) => min + Math.random() * (max - min);

const makePieces = () =>
  Array.from({ length: PIECE_COUNT }, () => ({
    "--x": `${random(0, 100)}%`,
    "--drift": `${random(-15, 15)}vw`,
    "--spin": `${random(-3, 3)}turn`,
    "--duration": `${random(3, 6)}s`,
    // Negative delays start pieces mid-fall so the screen fills immediately.
    "--delay": `${random(-6, 0)}s`,
    "--colour": `var(--rpf-${COLOURS[Math.floor(random(0, COLOURS.length))]}-600)`,
  }));

// Celebrates Python runs with full-screen confetti that clears after 20s.
const RunConfetti = () => {
  const codeRunTriggered = useSelector(
    (state) => state.editor.codeRunTriggered,
  );
  const isPython = useSelector(
    (state) => state.editor.project?.project_type === "python",
  );
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    if (codeRunTriggered && isPython) setBurst((count) => count + 1);
  }, [codeRunTriggered, isPython]);

  useEffect(() => {
    if (!burst) return;
    const timeout = setTimeout(() => setBurst(0), CONFETTI_DURATION_MS);
    return () => clearTimeout(timeout);
  }, [burst]);

  const pieces = useMemo(() => (burst ? makePieces() : []), [burst]);

  if (!burst) return null;

  return (
    <div
      key={burst}
      className="run-confetti"
      data-testid="run-confetti"
      aria-hidden="true"
      style={{ "--lifetime": `${CONFETTI_DURATION_MS}ms` }}
    >
      {pieces.map((style, i) => (
        <span key={i} className="run-confetti__piece" style={style} />
      ))}
    </div>
  );
};

export default RunConfetti;
