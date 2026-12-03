import type { NextConfig } from 'next';

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false, serverActions: { bodySizeLimit: '3mb' } },
  devIndicators: false,
  logging: false,

};

export default config;
