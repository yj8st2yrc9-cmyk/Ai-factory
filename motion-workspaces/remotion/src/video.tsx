import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export interface EffectoryIntroProps {
  title: string;
  subtitle: string;
  project: string;
}

export const EffectoryIntro: React.FC<EffectoryIntroProps> = ({ title, subtitle, project }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const entrance = spring({ frame, fps, config: { damping: 16, stiffness: 90, mass: 0.8 } });
  const fade = interpolate(frame, [0, 12, 24], [0, 1, 1], { extrapolateRight: "clamp" });
  const drift = interpolate(frame, [0, 149], [32, -18], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{
      background: "radial-gradient(circle at 75% 25%, #451111 0%, #171010 38%, #080808 100%)",
      color: "#fff",
      fontFamily: "Arial, Helvetica, sans-serif",
      justifyContent: "center",
      padding: 88,
      overflow: "hidden"
    }}>
      <AbsoluteFill style={{
        background: "linear-gradient(115deg, transparent 0%, rgba(255,35,35,0.12) 48%, transparent 70%)",
        transform: `translateX(${drift}px)`
      }} />
      <div style={{
        opacity: fade,
        color: "#ff3b3b",
        fontSize: 22,
        fontWeight: 700,
        letterSpacing: 8,
        marginBottom: 34,
        transform: `translateY(${(1 - entrance) * 24}px)`
      }}>{project.toUpperCase()}</div>
      <div style={{
        opacity: fade,
        fontSize: 76,
        lineHeight: 1.04,
        fontWeight: 800,
        maxWidth: 1000,
        transform: `translateY(${(1 - entrance) * 42}px) scale(${0.96 + entrance * 0.04})`
      }}>{title}</div>
      <div style={{
        opacity: interpolate(frame, [18, 38], [0, 1], { extrapolateRight: "clamp" }),
        color: "#c9c2c2",
        fontSize: 27,
        marginTop: 28,
        letterSpacing: 1.5
      }}>{subtitle}</div>
      <div style={{
        position: "absolute",
        left: 88,
        bottom: 62,
        width: interpolate(frame, [0, 149], [0, 280], { extrapolateRight: "clamp" }),
        height: 5,
        backgroundColor: "#ff3b3b"
      }} />
    </AbsoluteFill>
  );
};
