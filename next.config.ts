import type { NextConfig } from 'next';

const config: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    serverActions: { bodySizeLimit: '3mb' },
    cpus: process.platform === 'win32' ? 2 : undefined,
  },
  devIndicators: false,
  logging: false,

};

export default config;
