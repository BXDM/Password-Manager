import React from 'react';
import ReactDOM from 'react-dom/client';
import { App as AntdApp, ConfigProvider, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import App from './App.jsx';
import './index.css';

const sciFiTheme = {
  algorithm: theme.darkAlgorithm,
  token: {
    colorPrimary: '#22d3ee',
    colorInfo: '#a78bfa',
    colorSuccess: '#34d399',
    colorWarning: '#fbbf24',
    colorBgBase: '#05080c',
    colorBgLayout: '#05080c',
    colorBgContainer: 'rgba(15, 23, 42, 0.65)',
    colorBorder: 'rgba(34, 211, 238, 0.22)',
    colorBorderSecondary: 'rgba(34, 211, 238, 0.12)',
    borderRadius: 8,
    fontFamily:
      "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    colorText: 'rgba(226, 232, 240, 0.96)',
    colorTextSecondary: 'rgba(148, 163, 184, 0.92)',
    colorTextTertiary: 'rgba(100, 116, 139, 0.9)',
    wireframe: false,
  },
  components: {
    Table: {
      headerBg: 'rgba(8, 12, 22, 0.92)',
      headerColor: 'rgba(103, 232, 249, 0.9)',
      rowHoverBg: 'transparent',
      headerSortActiveBg: 'rgba(8, 12, 22, 0.92)',
      headerSortHoverBg: 'rgba(8, 12, 22, 0.92)',
      bodySortBg: 'transparent',
      borderColor: 'rgba(34, 211, 238, 0.12)',
      footerBg: 'transparent',
    },
    Card: {
      colorBgContainer: 'transparent',
      paddingLG: 4,
    },
    Modal: {
      contentBg: 'rgba(12, 18, 32, 0.96)',
      headerBg: 'rgba(12, 18, 32, 0.96)',
      footerBg: 'rgba(12, 18, 32, 0.96)',
      titleColor: 'rgba(226, 232, 240, 0.98)',
    },
    Input: {
      colorBgContainer: 'rgba(8, 12, 22, 0.85)',
      activeBorderColor: '#22d3ee',
      hoverBorderColor: 'rgba(34, 211, 238, 0.55)',
    },
    Button: {
      primaryShadow: '0 0 18px rgba(34, 211, 238, 0.35)',
    },
  },
};

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ConfigProvider locale={zhCN} theme={sciFiTheme}>
      <AntdApp>
        <App />
      </AntdApp>
    </ConfigProvider>
  </React.StrictMode>
);
