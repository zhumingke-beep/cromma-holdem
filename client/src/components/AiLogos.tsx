import React from 'react';
import type { AiModelId } from '@cromma-holdem/shared';
import claudeLogo from '@lobehub/icons-static-svg/icons/claude-color.svg';
import deepseekLogo from '@lobehub/icons-static-svg/icons/deepseek-color.svg';
import geminiLogo from '@lobehub/icons-static-svg/icons/gemini-color.svg';
import kimiLogo from '@lobehub/icons-static-svg/icons/kimi-color.svg';
import minimaxLogo from '@lobehub/icons-static-svg/icons/minimax-color.svg';
import openaiLogo from '@lobehub/icons-static-svg/icons/openai.svg';
import qwenLogo from '@lobehub/icons-static-svg/icons/qwen-color.svg';
import zhipuLogo from '@lobehub/icons-static-svg/icons/zhipu-color.svg';

interface Props {
  model: AiModelId;
  size?: number;
}

/** 100% Official Unmodified Brand SVG Logos (@lobehub/icons-static-svg) */
const OFFICIAL_LOGO_SRC: Record<AiModelId, { src: string; alt: string }> = {
  deepseek: { src: deepseekLogo, alt: 'DeepSeek' },
  qwen: { src: qwenLogo, alt: 'Qwen' },
  kimi: { src: kimiLogo, alt: 'Kimi' },
  glm: { src: zhipuLogo, alt: 'GLM / Zhipu AI' },
  minimax: { src: minimaxLogo, alt: 'MiniMax' },
  claude: { src: claudeLogo, alt: 'Claude' },
  gpt: { src: openaiLogo, alt: 'OpenAI GPT' },
  gemini: { src: geminiLogo, alt: 'Google Gemini' },
};

export const AiModelLogo: React.FC<Props> = ({ model, size = 36 }) => {
  const asset = OFFICIAL_LOGO_SRC[model];
  return (
    <img
      src={asset.src}
      alt={asset.alt}
      width={size}
      height={size}
      draggable={false}
      style={{
        width: size,
        height: size,
        display: 'block',
        objectFit: 'contain',
        userSelect: 'none',
        pointerEvents: 'none',
      }}
    />
  );
};
