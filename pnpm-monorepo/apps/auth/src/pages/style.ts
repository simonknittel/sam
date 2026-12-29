import { FONT_PATH } from "../paths.js";

/** An icon of Font Awesome, like in SAM. It gets the color of its element. */
const createIcon = (width: number, path: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toString()} 512"><path d="${path}"/></svg>`,
  )}")`;

const CHECK_ICON = createIcon(
  512,
  "M173.898 439.404l-166.4-166.4c-9.997-9.997-9.997-26.206 0-36.204l36.203-36.204c9.997-9.998 26.207-9.998 36.204 0L192 312.69 432.095 72.596c9.997-9.997 26.207-9.997 36.204 0l36.203 36.204c9.997 9.997 9.997 26.206 0 36.204l-294.4 294.401c-9.998 9.997-26.207 9.997-36.204-.001z",
);
const CROSS_ICON = createIcon(
  352,
  "M242.72 256l100.07-100.07c12.28-12.28 12.28-32.19 0-44.48l-22.24-22.24c-12.28-12.28-32.19-12.28-44.48 0L176 189.28 75.93 89.21c-12.28-12.28-32.19-12.28-44.48 0L9.21 111.45c-12.28 12.28-12.28 32.19 0 44.48L109.28 256 9.21 356.07c-12.28 12.28-12.28 32.19 0 44.48l22.24 22.24c12.28 12.28 32.2 12.28 44.48 0L176 322.72l100.07 100.07c12.28 12.28 32.2 12.28 44.48 0l22.24-22.24c12.28-12.28 12.28-32.19 0-44.48L242.72 256z",
);
const CHEVRON_ICON = createIcon(
  448,
  "M207.029 381.476L12.686 187.132c-9.373-9.373-9.373-24.569 0-33.941l22.667-22.667c9.357-9.357 24.522-9.375 33.901-.04L224 284.505l154.745-154.021c9.379-9.335 24.544-9.317 33.901.04l22.667 22.667c9.373 9.373 9.373 24.569 0 33.941L240.971 381.476c-9.373 9.372-24.569 9.372-33.942 0z",
);
const INFO_ICON = createIcon(
  512,
  "M256 8C119.043 8 8 119.083 8 256c0 136.997 111.043 248 248 248s248-111.003 248-248C504 119.083 392.957 8 256 8zm0 110c23.196 0 42 18.804 42 42s-18.804 42-42 42-42-18.804-42-42 18.804-42 42-42zm56 254c0 6.627-5.373 12-12 12h-88c-6.627 0-12-5.373-12-12v-24c0-6.627 5.373-12 12-12h12v-64h-12c-6.627 0-12-5.373-12-12v-24c0-6.627 5.373-12 12-12h64c6.627 0 12 5.373 12 12v100h12c6.627 0 12 5.373 12 12v24z",
);

/**
 * The look of SAM. The values come from the theme of the app (`globals.css`)
 * and from its components `Button2`, `YesNoCheckbox`, `TextInput`,
 * `Collapsible` and `PopoverBaseUI`: change them together.
 */
export const STYLE = `
@font-face{font-family:"Roboto Mono";src:url("${FONT_PATH}") format("woff2");font-weight:100 700;font-display:swap}
:root{color-scheme:dark;--interaction-300:hsl(0 69% 60%);--interaction-500:hsl(0 69% 45%);--interaction-700:hsl(0 69% 30%);--neutral-500:#737373;--neutral-700:#404040;--neutral-800:#262626;--neutral-900:#171717;--green-500:oklch(72.3% .219 149.579);--mono:"Roboto Mono",ui-monospace,monospace}
*{box-sizing:border-box;scrollbar-width:thin;scrollbar-color:var(--neutral-700) transparent}
body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:2rem 1rem;background:radial-gradient(hsla(0,0%,100%,.03) 1px,transparent 0),radial-gradient(circle farthest-side at bottom center,hsl(0 69% 10%/1),#000);background-size:15px 15px,100% 100%;color:hsl(0 0% 95%);font-family:ui-sans-serif,system-ui,sans-serif;font-size:1rem;line-height:1.5}
main{width:100%;max-width:30rem}
h1{margin:0 1rem 1rem;font-family:var(--mono);font-size:1.25rem;font-weight:700;line-height:1.75rem;text-align:center;text-transform:uppercase}
p,ul{margin:0}
ul{padding-left:1.25rem}
.box{display:flex;flex-direction:column;gap:1rem;padding:1rem;border-radius:.5rem .5rem 1rem .5rem;corner-shape:round round bevel round;background:rgb(38 38 38/.5)}
.name{margin-top:.25rem;font-size:1.5rem;font-weight:700;line-height:2rem;overflow-wrap:anywhere}
.muted{color:var(--neutral-500);font-size:.875rem;line-height:1.25rem;overflow-wrap:anywhere}
.stack{display:flex;flex-direction:column;gap:.5rem}
.note{display:flex;flex-direction:column;gap:.5rem;padding:.75rem;border-radius:.25rem;background:rgb(38 38 38/.5);font-size:.875rem;line-height:1.25rem}
form{display:flex;flex-direction:column;gap:1rem}
:focus-visible{outline:2px solid var(--interaction-700);outline-offset:4px}
.field{display:block;color:rgb(255 255 255/.9)}
.field>input{display:block;width:100%;margin-top:.5rem;padding:.5rem;border:1px solid var(--neutral-800);border-radius:.25rem;background:var(--neutral-900);color:hsl(0 0% 95%);font:inherit}
input[type=checkbox]{appearance:none;flex:none;display:grid;place-items:center;width:2rem;height:2rem;margin:0;border-radius:.25rem;background:var(--neutral-700);cursor:pointer;forced-color-adjust:none}
input[type=checkbox]::before{content:"";width:1.5rem;height:1.5rem;mask:${CHECK_ICON} center/contain no-repeat}
input[type=checkbox]:is(:hover,:focus-visible)::before,label:hover>input[type=checkbox]::before{background:color-mix(in oklab,var(--green-500) 50%,transparent)}
input[type=checkbox]:checked::before{background:var(--green-500)!important}
details{border:1px solid rgb(255 255 255/.05);border-radius:.25rem}
summary{display:flex;align-items:center;gap:.5rem;padding:.5rem .75rem;border-radius:.25rem;background:rgb(255 255 255/.05);font-size:.875rem;line-height:1.25rem;list-style:none;cursor:pointer}
summary::-webkit-details-marker{display:none}
summary:is(:hover,:focus-visible){background:rgb(255 255 255/.1)}
summary:active{background:rgb(255 255 255/.15)}
summary>.muted{flex:none;margin-left:auto}
summary::after{content:"";flex:none;width:.875rem;height:.875rem;background:var(--neutral-500);mask:${CHEVRON_ICON} center/contain no-repeat}
[open]>summary{border-radius:.25rem .25rem 0 0}
[open]>summary::after{rotate:180deg}
.groups{display:flex;flex-direction:column;gap:.5rem;padding:.75rem;border-top:1px solid rgb(255 255 255/.05)}
.group{display:flex;align-items:flex-start;gap:.5rem}
.group>input{margin:.1875rem 0}
.group>details{flex:1;min-width:0}
.tools{display:flex;flex-direction:column;gap:.5rem;padding:.75rem;border-top:1px solid rgb(255 255 255/.05);list-style:none}
.tool{display:flex;align-items:center;justify-content:space-between;gap:.25rem}
.tool>label{display:flex;align-items:center;gap:.5rem;min-width:0;cursor:pointer;font-size:.875rem;line-height:1.25rem}
.group:has(>input:not(:checked)) .tool>label{opacity:.5;pointer-events:none}
.info{display:grid;place-items:center;flex:none;width:2rem;height:2rem;padding:0;border:0;border-radius:.25rem;background:none;color:var(--neutral-500);cursor:pointer;transition:color .15s}
.info::before{content:"";width:.875rem;height:.875rem;background:currentColor;mask:${INFO_ICON} center/contain no-repeat}
.info:is(:hover,:focus-visible){color:var(--interaction-500)}
.info:active{scale:.95}
.popover{max-width:min(20rem,calc(100vw - 2rem));padding:1rem;border:1px solid rgb(255 255 255/.2);border-radius:.25rem;background:#000;color:inherit;font-size:.875rem;line-height:1.25rem;transition:opacity .2s,scale .2s}
@starting-style{.popover:popover-open{opacity:0;scale:.9}}
/* Without it, the popover is in the center of the screen */
@supports (position-area:bottom){.popover{inset:auto;margin:.5rem 1rem;position-area:bottom;position-try-fallbacks:flip-block}}
.actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:.5rem}
/* The list of the tools can be longer than the screen */
form .actions{position:sticky;bottom:0;margin:0 -1rem -1rem;padding:1rem;border-radius:0 0 1rem .5rem;corner-shape:round round bevel round;background:#181313}
.reversed{flex-direction:row-reverse;justify-content:flex-start}
.button{display:flex;align-items:center;justify-content:center;gap:.25rem;min-height:2rem;padding:.25rem .5rem;border:0;border-radius:.25rem;background:var(--interaction-500);color:#fafafa;font-family:var(--mono);font-size:.875rem;font-weight:400;line-height:1.25rem;text-decoration:none;text-transform:uppercase;cursor:pointer;transition:color .15s,background-color .15s,border-color .15s}
.button:hover{background:var(--interaction-300)}
.button:active{scale:.95}
.secondary{border:1px solid var(--interaction-500);background:transparent;color:var(--interaction-500)}
.secondary:hover{border-color:var(--interaction-300);background:transparent;color:var(--interaction-300)}
.allow::before,.deny::before{content:"";width:.75rem;height:.75rem;background:currentColor;mask:${CHECK_ICON} center/contain no-repeat}
.deny::before{mask-image:${CROSS_ICON}}
@media (prefers-reduced-motion:reduce){*{transition-duration:0s!important}}
`;
