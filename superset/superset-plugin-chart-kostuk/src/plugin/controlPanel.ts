import { AUTHOR_BADGE } from '../types.ts';

/**
 * Superset Explore Control Panel configuration exposing AetherSense AI
 * conformal parameters, visual customization, and live WebSocket streaming.
 */
export const controlPanel = {
  controlPanelSections: [
    {
      label: 'Query',
      expanded: true,
      controlSetRows: [
        ['groupby'],
        ['metrics'],
        ['adhoc_filters'],
        ['row_limit'],
      ],
    },
    {
      label: 'AetherSense AI & Author',
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'headerText',
            config: {
              type: 'TextControl',
              label: 'Chart Header Title',
              default: 'Muhammet Enes Kostuk — AetherSense AI Telemetry',
            },
          },
        ],
        [
          {
            name: 'authorBadge',
            config: {
              type: 'TextControl',
              label: 'Student Attribution Badge',
              default: AUTHOR_BADGE,
            },
          },
        ],
        [
          {
            name: 'alpha',
            config: {
              type: 'TextControl',
              label: 'Conformal Miscoverage (alpha)',
              default: '0.05',
              isFloat: true,
              description: 'Target ACI band coverage is 1 - alpha (e.g., 0.05 => 95%).',
            },
          },
        ],
        [
          {
            name: 'anomalyThreshold',
            config: {
              type: 'TextControl',
              label: 'Ensemble Anomaly Threshold',
              default: '0.62',
              isFloat: true,
            },
          },
        ],
        [
          {
            name: 'showConformalBand',
            config: {
              type: 'CheckboxControl',
              label: 'Show Adaptive Conformal Band',
              default: true,
            },
          },
        ],
        [
          {
            name: 'accentColor',
            config: {
              type: 'TextControl',
              label: 'Accent Hex Color',
              default: '#38bdf8',
            },
          },
        ],
      ],
    },
    {
      label: 'Live WebSocket Telemetry',
      expanded: false,
      controlSetRows: [
        [
          {
            name: 'enableWebSocket',
            config: {
              type: 'CheckboxControl',
              label: 'Overlay Live WebSocket Stream',
              default: false,
            },
          },
        ],
        [
          {
            name: 'wsUrl',
            config: {
              type: 'TextControl',
              label: 'WebSocket URL',
              default: 'ws://localhost:8091/ws',
            },
          },
        ],
      ],
    },
  ],
};

export default controlPanel;
