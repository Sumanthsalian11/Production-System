import React from 'react';
import styled from 'styled-components';
import logoSrc from "../assets/Logo.png?inline";

/* Brand loader: Advanced 3D holographic glass-titanium MPI medallion inside a
   3-axis calibrated gyroscopic gimbal, edge-lit sapphire core, laser scan
   sheen, perspective floor grid, caustic shadow, and precision progress bar.
   Markup/CSS is mirrored 1:1 in index.html (#pre-loader-overlay) so the
   hand-off from the static pre-mount loader to React is seamless. */
const Loader = () => {
  return (
    <StyledWrapper>
      <div aria-label="Loading" role="img" className="mpi-loader">
        <div className="mpi-loader__halo" />

        <div className="mpi-loader__particles" aria-hidden="true">
          <span className="mpi-loader__dot mpi-loader__dot--1" />
          <span className="mpi-loader__dot mpi-loader__dot--2" />
          <span className="mpi-loader__dot mpi-loader__dot--3" />
          <span className="mpi-loader__dot mpi-loader__dot--4" />
          <span className="mpi-loader__dot mpi-loader__dot--5" />
          <span className="mpi-loader__dot mpi-loader__dot--6" />
        </div>

        <div className="mpi-loader__stage">
          {/* Axis 1: Outer Calibrated Gimbal + Telemetry Ticks */}
          <div className="mpi-loader__orbit mpi-loader__orbit--outer">
            <div className="mpi-loader__spinner mpi-loader__spinner--outer">
              <div className="mpi-loader__ticks" />
              <div className="mpi-loader__ring mpi-loader__ring--outer" />
              <span className="mpi-loader__comet mpi-loader__comet--outer" />
              <span className="mpi-loader__comet mpi-loader__comet--outer-tail" />
            </div>
          </div>

          {/* Axis 2: Mid Counter-Rotating Equatorial Ring */}
          <div className="mpi-loader__orbit mpi-loader__orbit--mid">
            <div className="mpi-loader__spinner mpi-loader__spinner--mid">
              <div className="mpi-loader__ring mpi-loader__ring--mid" />
              <span className="mpi-loader__comet mpi-loader__comet--mid" />
            </div>
          </div>

          {/* Axis 3: Inner Meridian Energy Ring */}
          <div className="mpi-loader__orbit mpi-loader__orbit--inner">
            <div className="mpi-loader__spinner mpi-loader__spinner--inner">
              <div className="mpi-loader__ring mpi-loader__ring--inner" />
              <span className="mpi-loader__comet mpi-loader__comet--inner" />
            </div>
          </div>

          {/* 3D Extruded Crystal-Titanium Medallion */}
          <div className="mpi-loader__prism">
            <div className="mpi-loader__depth mpi-loader__depth--7" />
            <div className="mpi-loader__depth mpi-loader__depth--6" />
            <div className="mpi-loader__depth mpi-loader__depth--5" />
            <div className="mpi-loader__core-glow" />
            <div className="mpi-loader__depth mpi-loader__depth--4" />
            <div className="mpi-loader__depth mpi-loader__depth--3" />
            <div className="mpi-loader__depth mpi-loader__depth--2" />
            <div className="mpi-loader__depth mpi-loader__depth--1" />

            <div className="mpi-loader__face">
              <div className="mpi-loader__microgrid" />
              <div className="mpi-loader__sheen" />
              <div className="mpi-loader__scan" />
            </div>

            <div className="mpi-loader__corners" aria-hidden="true">
              <span /><span /><span /><span />
            </div>

            <div className="mpi-loader__logo">
              <img src={logoSrc} alt="" />
            </div>
          </div>
        </div>

        <div className="mpi-loader__floor" aria-hidden="true">
          <div className="mpi-loader__floor-grid" />
        </div>
        <div className="mpi-loader__caustic" aria-hidden="true" />
        <div className="mpi-loader__shadow" aria-hidden="true" />

        <div className="mpi-loader__bar"><span /></div>
        <div className="mpi-loader__label" aria-hidden="true">
          <i className="mpi-loader__led" />
          <span>LOADING</span>
        </div>
      </div>
    </StyledWrapper>
  );
};

const StyledWrapper = styled.div`
  .mpi-loader {
    position: relative;
    width: 248px;
    height: 256px;
    display: grid;
    place-items: center;
    perspective: 1050px;
    perspective-origin: 50% 44%;
    user-select: none;
    font-family: "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif;
  }

  .mpi-loader__halo {
    position: absolute;
    top: 14px;
    width: 214px;
    height: 214px;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      rgba(128, 214, 255, 0.36) 0%,
      rgba(45, 134, 255, 0.18) 44%,
      rgba(0, 65, 187, 0) 72%
    );
    animation: mpiHaloPulse 4.4s ease-in-out infinite;
    pointer-events: none;
  }

  /* ── Ambient Floating Light Motes ── */
  .mpi-loader__particles {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .mpi-loader__dot {
    position: absolute;
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: #dff6ff;
    box-shadow: 0 0 8px 1.5px rgba(130, 222, 255, 0.85);
    opacity: 0;
    animation: mpiParticleFloat 3.6s ease-in-out infinite;
  }
  .mpi-loader__dot--1 { left: 22%; top: 68%; animation-delay: 0s; }
  .mpi-loader__dot--2 { left: 79%; top: 62%; animation-delay: 0.7s; width: 2.5px; height: 2.5px; }
  .mpi-loader__dot--3 { left: 16%; top: 42%; animation-delay: 1.4s; width: 2px; height: 2px; }
  .mpi-loader__dot--4 { left: 84%; top: 38%; animation-delay: 2.1s; }
  .mpi-loader__dot--5 { left: 32%; top: 24%; animation-delay: 2.8s; width: 2px; height: 2px; }
  .mpi-loader__dot--6 { left: 70%; top: 22%; animation-delay: 1.1s; width: 2.5px; height: 2.5px; }

  .mpi-loader__stage {
    position: relative;
    width: 214px;
    height: 214px;
    margin-top: -18px;
    display: grid;
    place-items: center;
    transform-style: preserve-3d;
  }

  /* ── 3-Axis Calibrated Gyroscopic Gimbal ── */
  .mpi-loader__orbit {
    position: absolute;
    display: grid;
    place-items: center;
    transform-style: preserve-3d;
    pointer-events: none;
  }
  .mpi-loader__orbit--outer {
    width: 206px;
    height: 206px;
    transform: rotateX(72deg) rotateY(-16deg);
  }
  .mpi-loader__orbit--mid {
    width: 174px;
    height: 174px;
    transform: rotateX(76deg) rotateY(22deg);
  }
  .mpi-loader__orbit--inner {
    width: 148px;
    height: 148px;
    transform: rotateX(-56deg) rotateY(-28deg);
  }

  .mpi-loader__spinner {
    position: relative;
    width: 100%;
    height: 100%;
    transform-style: preserve-3d;
    will-change: transform;
  }
  .mpi-loader__spinner--outer { animation: mpiOrbitCW 3.1s linear infinite; }
  .mpi-loader__spinner--mid { animation: mpiOrbitCCW 2.15s linear infinite; }
  .mpi-loader__spinner--inner { animation: mpiOrbitCW 2.7s linear infinite; }

  .mpi-loader__ticks {
    position: absolute;
    inset: -5px;
    border-radius: 50%;
    background: repeating-conic-gradient(
      from 0deg,
      rgba(215, 242, 255, 0.55) 0deg 1.3deg,
      rgba(255, 255, 255, 0) 1.3deg 6deg
    );
    -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px), #000 calc(100% - 1px), transparent 100%);
            mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px), #000 calc(100% - 1px), transparent 100%);
    opacity: 0.72;
  }

  .mpi-loader__ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
  }
  .mpi-loader__ring--outer {
    background: conic-gradient(
      from 0deg,
      rgba(255, 255, 255, 0.98) 0deg,
      rgba(130, 224, 255, 0.78) 48deg,
      rgba(110, 195, 255, 0.14) 140deg,
      rgba(255, 255, 255, 0.88) 180deg,
      rgba(130, 224, 255, 0.35) 225deg,
      rgba(255, 255, 255, 0.05) 315deg,
      rgba(255, 255, 255, 0.98) 360deg
    );
    -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
            mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
  }
  .mpi-loader__ring--mid {
    background: conic-gradient(
      from 90deg,
      rgba(255, 255, 255, 0.92) 0deg,
      rgba(165, 234, 255, 0.55) 70deg,
      rgba(255, 255, 255, 0.06) 220deg,
      rgba(255, 255, 255, 0.92) 360deg
    );
    -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 1.5px));
            mask: radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 1.5px));
  }
  .mpi-loader__ring--inner {
    background: conic-gradient(
      from 200deg,
      rgba(180, 238, 255, 0.95) 0deg,
      rgba(255, 255, 255, 0.6) 65deg,
      rgba(255, 255, 255, 0.05) 200deg,
      rgba(180, 238, 255, 0.95) 360deg
    );
    -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px));
            mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px));
  }

  .mpi-loader__comet {
    position: absolute;
    left: 50%;
    border-radius: 999px;
    transform: translateX(-50%);
    background: radial-gradient(circle, #ffffff 35%, rgba(155, 230, 255, 0.95) 100%);
  }
  .mpi-loader__comet--outer {
    top: -2px;
    width: 18px;
    height: 6px;
    box-shadow: 0 0 10px 2px #ffffff, 0 0 24px 6px rgba(96, 208, 255, 0.95);
  }
  .mpi-loader__comet--outer-tail {
    bottom: -2px;
    width: 12px;
    height: 4px;
    box-shadow: 0 0 8px 1.5px #ffffff, 0 0 16px 4px rgba(120, 218, 255, 0.8);
  }
  .mpi-loader__comet--mid {
    top: -1.5px;
    width: 14px;
    height: 5px;
    box-shadow: 0 0 8px 2px #ffffff, 0 0 18px 4px rgba(145, 226, 255, 0.85);
  }
  .mpi-loader__comet--inner {
    bottom: -1.5px;
    width: 12px;
    height: 4.5px;
    box-shadow: 0 0 7px 1.5px #ffffff, 0 0 14px 3.5px rgba(155, 230, 255, 0.85);
  }

  /* ── 3D Extruded Crystal-Titanium Medallion ── */
  .mpi-loader__prism {
    position: relative;
    width: 100px;
    height: 100px;
    transform-style: preserve-3d;
    animation: mpiFloatTilt 4.4s linear infinite;
    will-change: transform;
  }

  .mpi-loader__depth {
    position: absolute;
    inset: 0;
    border-radius: 25px;
    pointer-events: none;
  }
  .mpi-loader__depth--7 {
    transform: translateZ(-14px);
    background: linear-gradient(145deg, #1b3e8c 0%, #091d52 100%);
    box-shadow: 0 22px 40px -10px rgba(0, 10, 42, 0.65);
  }
  .mpi-loader__depth--6 { transform: translateZ(-12px); background: linear-gradient(145deg, #2d59b5 0%, #122d6e 100%); }
  .mpi-loader__depth--5 { transform: translateZ(-10px); background: linear-gradient(145deg, #4b7bd1 0%, #1e4696 100%); }
  .mpi-loader__core-glow {
    position: absolute;
    inset: -1px;
    border-radius: 26px;
    transform: translateZ(-7px);
    background: linear-gradient(135deg, rgba(160, 232, 255, 0.9), rgba(62, 166, 255, 0.75));
    box-shadow: 0 0 18px 2px rgba(95, 205, 255, 0.55);
    pointer-events: none;
  }
  .mpi-loader__depth--4 { transform: translateZ(-8px); background: linear-gradient(145deg, #74a1eb 0%, #2e5cb3 100%); }
  .mpi-loader__depth--3 { transform: translateZ(-6px); background: linear-gradient(145deg, #9fc2fa 0%, #4877cc 100%); }
  .mpi-loader__depth--2 { transform: translateZ(-4px); background: linear-gradient(145deg, #c6dcff 0%, #6d97e3 100%); }
  .mpi-loader__depth--1 { transform: translateZ(-2px); background: linear-gradient(145deg, #e7f0ff 0%, #9abbf5 100%); }

  .mpi-loader__face {
    position: absolute;
    inset: 0;
    border-radius: 25px;
    transform: translateZ(0px);
    background: linear-gradient(148deg, #ffffff 0%, #f1f6ff 54%, #d8e7ff 100%);
    box-shadow:
      inset 1.5px 1.5px 2px rgba(255, 255, 255, 1),
      inset -2px -3px 6px rgba(0, 48, 152, 0.18),
      0 0 0 1px rgba(255, 255, 255, 0.78);
    overflow: hidden;
  }

  .mpi-loader__microgrid {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(0, 72, 188, 0.04) 1px, transparent 1px),
      linear-gradient(90deg, rgba(0, 72, 188, 0.04) 1px, transparent 1px);
    background-size: 10px 10px;
    pointer-events: none;
  }

  .mpi-loader__sheen {
    position: absolute;
    inset: -38%;
    background: linear-gradient(
      115deg,
      rgba(255, 255, 255, 0) 36%,
      rgba(255, 255, 255, 0.85) 50%,
      rgba(176, 232, 255, 0.32) 56%,
      rgba(255, 255, 255, 0) 68%
    );
    animation: mpiGlassSheen 4.4s ease-in-out infinite;
    will-change: transform;
    pointer-events: none;
  }

  .mpi-loader__scan {
    position: absolute;
    left: 0;
    right: 0;
    height: 16px;
    background: linear-gradient(
      180deg,
      rgba(56, 182, 255, 0) 0%,
      rgba(56, 182, 255, 0.18) 55%,
      rgba(145, 228, 255, 0.52) 95%,
      rgba(255, 255, 255, 0.85) 100%
    );
    animation: mpiLaserScan 2.6s cubic-bezier(0.45, 0, 0.25, 1) infinite;
    will-change: transform, opacity;
    pointer-events: none;
  }

  .mpi-loader__corners {
    position: absolute;
    inset: 0;
    transform: translateZ(1.5px);
    pointer-events: none;
  }
  .mpi-loader__corners span {
    position: absolute;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #ffffff 0%, #9ab8eb 65%, #4d73b8 100%);
    box-shadow: 0 0.5px 1px rgba(0, 32, 102, 0.35);
  }
  .mpi-loader__corners span:nth-child(1) { top: 9px; left: 9px; }
  .mpi-loader__corners span:nth-child(2) { top: 9px; right: 9px; }
  .mpi-loader__corners span:nth-child(3) { bottom: 9px; left: 9px; }
  .mpi-loader__corners span:nth-child(4) { bottom: 9px; right: 9px; }

  .mpi-loader__logo {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    transform: translateZ(9px);
    pointer-events: none;
  }
  .mpi-loader__logo img {
    width: 72px;
    height: auto;
    object-fit: contain;
    filter: drop-shadow(0 4px 5px rgba(0, 34, 112, 0.26));
  }

  /* ── 3D Perspective Floor Grid, Caustic & Shadow ── */
  .mpi-loader__floor {
    position: absolute;
    bottom: 22px;
    width: 240px;
    height: 70px;
    perspective: 260px;
    -webkit-mask-image: radial-gradient(ellipse 50% 48% at 50% 50%, #000 18%, transparent 72%);
            mask-image: radial-gradient(ellipse 50% 48% at 50% 50%, #000 18%, transparent 72%);
    pointer-events: none;
  }
  .mpi-loader__floor-grid {
    width: 100%;
    height: 150%;
    transform: rotateX(74deg);
    background-image:
      linear-gradient(rgba(155, 224, 255, 0.24) 1px, transparent 1px),
      linear-gradient(90deg, rgba(155, 224, 255, 0.24) 1px, transparent 1px);
    background-size: 20px 20px;
    background-position: center center;
  }

  .mpi-loader__caustic {
    position: absolute;
    bottom: 42px;
    width: 120px;
    height: 18px;
    border-radius: 50%;
    background: radial-gradient(
      closest-side,
      rgba(130, 222, 255, 0.42) 0%,
      rgba(64, 168, 255, 0.16) 55%,
      rgba(0, 65, 187, 0) 100%
    );
    animation: mpiCausticPulse 4.4s cubic-bezier(0.42, 0, 0.28, 1) infinite;
    pointer-events: none;
  }

  .mpi-loader__shadow {
    position: absolute;
    bottom: 42px;
    width: 96px;
    height: 16px;
    border-radius: 50%;
    background: radial-gradient(
      closest-side,
      rgba(0, 10, 42, 0.62) 0%,
      rgba(0, 18, 66, 0.24) 58%,
      rgba(0, 18, 66, 0) 100%
    );
    animation: mpiShadowScale 4.4s cubic-bezier(0.42, 0, 0.28, 1) infinite;
    will-change: transform, opacity;
    pointer-events: none;
  }

  /* ── Recessed Glass Progress Bar & Status Label ── */
  .mpi-loader__bar {
    position: absolute;
    bottom: 20px;
    width: 132px;
    height: 4px;
    border-radius: 999px;
    background: rgba(0, 14, 54, 0.38);
    box-shadow:
      inset 0 1px 2px rgba(0, 0, 0, 0.5),
      0 1px 0 rgba(255, 255, 255, 0.22);
    overflow: hidden;
  }
  .mpi-loader__bar span {
    display: block;
    width: 42%;
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, rgba(160, 226, 255, 0.35) 0%, #ffffff 55%, #b8ecff 100%);
    box-shadow: 0 0 12px rgba(145, 225, 255, 0.95);
    animation: mpiSweep 1.35s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    will-change: transform;
  }

  .mpi-loader__label {
    position: absolute;
    bottom: -2px;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.28em;
    color: rgba(226, 244, 255, 0.88);
    text-shadow: 0 1px 8px rgba(0, 18, 66, 0.55);
  }
  .mpi-loader__led {
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #8be6ff;
    box-shadow: 0 0 8px 1.5px rgba(139, 230, 255, 0.9);
    animation: mpiLedBlink 1.2s ease-in-out infinite;
  }

  @keyframes mpiOrbitCW {
    from { transform: rotateZ(0deg); }
    to { transform: rotateZ(360deg); }
  }
  @keyframes mpiOrbitCCW {
    from { transform: rotateZ(360deg); }
    to { transform: rotateZ(0deg); }
  }
  @keyframes mpiFloatTilt {
    0%, 100% { transform: translate3d(0, -6px, 0) rotateX(10deg) rotateY(0deg) rotateZ(0deg); }
    12.5% { transform: translate3d(0, -4.2px, 2px) rotateX(7.1deg) rotateY(-10.6deg) rotateZ(-1deg); }
    25% { transform: translate3d(0, 0px, 4px) rotateX(0deg) rotateY(-15deg) rotateZ(-1.4deg); }
    37.5% { transform: translate3d(0, 4.2px, 2px) rotateX(-7.1deg) rotateY(-10.6deg) rotateZ(-1deg); }
    50% { transform: translate3d(0, 6px, 0) rotateX(-10deg) rotateY(0deg) rotateZ(0deg); }
    62.5% { transform: translate3d(0, 4.2px, 2px) rotateX(-7.1deg) rotateY(10.6deg) rotateZ(1deg); }
    75% { transform: translate3d(0, 0px, 4px) rotateX(0deg) rotateY(15deg) rotateZ(1.4deg); }
    87.5% { transform: translate3d(0, -4.2px, 2px) rotateX(7.1deg) rotateY(10.6deg) rotateZ(1deg); }
  }
  @keyframes mpiGlassSheen {
    0%, 100% { transform: translateX(-58%) translateY(-10%); opacity: 0.4; }
    50% { transform: translateX(58%) translateY(10%); opacity: 0.95; }
  }
  @keyframes mpiLaserScan {
    0% { transform: translateY(-20px); opacity: 0; }
    15% { opacity: 0.9; }
    85% { opacity: 0.9; }
    100% { transform: translateY(108px); opacity: 0; }
  }
  @keyframes mpiShadowScale {
    0%, 100% { transform: scale(0.84); opacity: 0.52; }
    50% { transform: scale(1.08); opacity: 0.9; }
  }
  @keyframes mpiCausticPulse {
    0%, 100% { transform: scale(0.88); opacity: 0.45; }
    50% { transform: scale(1.12); opacity: 0.92; }
  }
  @keyframes mpiHaloPulse {
    0%, 100% { transform: scale(0.94); opacity: 0.72; }
    50% { transform: scale(1.08); opacity: 1; }
  }
  @keyframes mpiParticleFloat {
    0% { transform: translateY(8px) scale(0.6); opacity: 0; }
    35% { opacity: 0.9; }
    70% { opacity: 0.6; }
    100% { transform: translateY(-26px) scale(1.1); opacity: 0; }
  }
  @keyframes mpiSweep {
    0% { transform: translateX(-115%); }
    100% { transform: translateX(255%); }
  }
  @keyframes mpiLedBlink {
    0%, 100% { opacity: 0.45; transform: scale(0.85); }
    50% { opacity: 1; transform: scale(1.1); }
  }

  @media (prefers-reduced-motion: reduce) {
    .mpi-loader__spinner--outer,
    .mpi-loader__spinner--inner,
    .mpi-loader__spinner--mid,
    .mpi-loader__prism,
    .mpi-loader__sheen,
    .mpi-loader__scan,
    .mpi-loader__shadow,
    .mpi-loader__caustic,
    .mpi-loader__halo,
    .mpi-loader__dot,
    .mpi-loader__led,
    .mpi-loader__bar span {
      animation-duration: 6s;
    }
  }
`;

export default Loader;
