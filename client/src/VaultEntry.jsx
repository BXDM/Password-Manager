import { App as AntdApp, Button, Card, Form, Input, Space, Typography } from 'antd';
import { LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { vaultSetup, vaultUnlock } from './api';

const { Title, Text } = Typography;

export default function VaultEntry({ mode, onSuccess }) {
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm();
  const isSetup = mode === 'setup';

  const onFinish = async (values) => {
    try {
      if (isSetup) {
        await vaultSetup(values.masterPassword);
        message.success('保险库已初始化');
      } else {
        await vaultUnlock(values.masterPassword);
        message.success('已解锁');
      }
      onSuccess();
    } catch (e) {
      message.error(e.message || '操作失败');
    }
  };

  return (
    <>
      <div className="sci-fi-bg" aria-hidden />
      <div
        className="app-shell"
        style={{
          padding: '5px 2.5px',
          maxWidth: 440,
          margin: '0 auto',
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Card variant="borderless" className="sci-fi-glass-card" style={{ width: '100%' }}>
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <div style={{ textAlign: 'center' }}>
              {isSetup ? (
                <SafetyCertificateOutlined style={{ fontSize: 36, color: '#22d3ee' }} />
              ) : (
                <LockOutlined style={{ fontSize: 36, color: '#22d3ee' }} />
              )}
              <Title level={4} className="sci-fi-title" style={{ marginTop: 8 }}>
                {isSetup ? '创建主密码' : '解锁保险库'}
              </Title>
              <Text type="secondary">
                {isSetup
                  ? '主密码用于派生加密密钥（PBKDF2），不会写入数据库。至少 8 位。'
                  : '输入主密码以解密本地条目（AES-256-GCM）。'}
              </Text>
            </div>

            <Form form={form} layout="vertical" onFinish={onFinish} requiredMark={false}>
              <Form.Item
                name="masterPassword"
                label="主密码"
                rules={[
                  { required: true, message: '请输入主密码' },
                  { min: 8, message: '至少 8 位' },
                ]}
              >
                <Input.Password placeholder="主密码" autoComplete="new-password" />
              </Form.Item>
              {isSetup ? (
                <Form.Item
                  name="confirmPassword"
                  label="确认主密码"
                  dependencies={['masterPassword']}
                  rules={[
                    { required: true, message: '请再次输入' },
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        if (!value || getFieldValue('masterPassword') === value) {
                          return Promise.resolve();
                        }
                        return Promise.reject(new Error('两次输入不一致'));
                      },
                    }),
                  ]}
                >
                  <Input.Password placeholder="再次输入" autoComplete="new-password" />
                </Form.Item>
              ) : null}
              <Form.Item>
                <Button type="primary" className="sci-fi-primary-btn" htmlType="submit" block size="large">
                  {isSetup ? '初始化保险库' : '解锁'}
                </Button>
              </Form.Item>
            </Form>
          </Space>
        </Card>
      </div>
    </>
  );
}
