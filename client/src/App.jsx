import { forwardRef, useCallback, useEffect, useMemo, useState } from 'react';
import {
  App as AntdApp,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
} from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  LockOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import {
  createPassword,
  deletePassword,
  fetchPasswords,
  fetchVaultStatus,
  getVaultToken,
  setVaultToken,
  updatePassword,
  vaultLock,
} from './api';
import VaultEntry from './VaultEntry.jsx';
import {
  formatUpdatedAt,
  isLoginFlag,
  maskPassword,
  mergeFormEntryValues,
} from './utils/entryHelpers.js';

const { Title, Text } = Typography;

/** 与弹窗内钥匙一致，使用 public/key.svg（勿用仓库根路径，Vite 只托管 client/public） */
function LoginKeyImg({ className, title: tip }) {
  return (
    <img
      src="/key.svg"
      alt=""
      className={className}
      title={tip}
      draggable={false}
    />
  );
}

/** 表单内：描边钥匙；forwardRef 以便 Form.Item 正确挂载受控字段 */
const KeyLoginToggle = forwardRef(function KeyLoginToggle(props, ref) {
  const checked = props.checked ?? !!props.value;
  const { onChange } = props;
  return (
    <button
      ref={ref}
      type="button"
      className={`login-key-toggle ${checked ? 'login-key-toggle--on' : ''}`}
      onClick={() => onChange?.(!checked)}
      title={checked ? '已标记为登录方式，点击取消' : '点击标记为登录方式'}
      aria-pressed={checked}
    >
      <LoginKeyImg className="login-key-icon" />
    </button>
  );
});

function useTableBodyHeight(offset) {
  const [y, setY] = useState(500);
  useEffect(() => {
    const calc = () => {
      setY(Math.max(320, window.innerHeight - offset));
    };
    calc();
    window.addEventListener('resize', calc);
    return () => window.removeEventListener('resize', calc);
  }, [offset]);
  return y;
}

export default function App() {
  const { message, modal } = AntdApp.useApp();
  const [phase, setPhase] = useState('boot');
  const [list, setList] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [pingMs, setPingMs] = useState('—');
  const tableScrollY = useTableBodyHeight(260);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();
  /** 新增条目：先 readOnly，聚焦后再输入，避免浏览器在弹窗打开时自动填充密码 */
  const [entryPasswordAntiAutofill, setEntryPasswordAntiAutofill] = useState(true);
  const [entryPasswordFieldNonce, setEntryPasswordFieldNonce] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    const t0 = performance.now();
    try {
      const rows = await fetchPasswords();
      setList(rows);
      setPingMs(((performance.now() - t0).toFixed(1)));
    } catch (e) {
      message.error(e.message || '加载失败');
      setPingMs('—');
      if (e.code === 'LOCKED' || e.code === 'SESSION_EXPIRED' || e.status === 401) {
        setVaultToken(null);
        setPhase('unlock');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { initialized } = await fetchVaultStatus();
        if (cancelled) return;
        if (!initialized) {
          setPhase('setup');
          return;
        }
        if (!getVaultToken()) {
          setPhase('unlock');
          return;
        }
        setPhase('app');
      } catch {
        if (!cancelled) {
          message.error('无法连接后端，请确认已运行 npm run dev / node server');
          setPhase('connerror');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (phase !== 'app') return;
    load();
  }, [phase, load]);

  /** Modal 使用 destroyOnHidden 时，关闭后 Form 会卸载；须在 open 之后再 setFieldsValue，否则会触发 useForm 未连接警告 */
  useEffect(() => {
    if (!modalOpen) return;
    if (editing) {
      form.setFieldsValue({
        title: editing.title,
        account: editing.account ?? '',
        username: editing.username ?? '',
        phone: editing.phone ?? '',
        password: editing.password,
        url: editing.url,
        notes: editing.notes,
        login_use_account: isLoginFlag(editing.login_use_account),
        login_use_username: isLoginFlag(editing.login_use_username),
        login_use_phone: isLoginFlag(editing.login_use_phone),
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        title: undefined,
        account: undefined,
        username: undefined,
        phone: undefined,
        password: undefined,
        url: undefined,
        notes: undefined,
        login_use_account: false,
        login_use_username: false,
        login_use_phone: false,
      });
    }
  }, [modalOpen, editing, form]);

  const handleVaultSuccess = useCallback(() => {
    setPhase('app');
  }, []);

  const handleLock = async () => {
    try {
      await vaultLock();
      setPhase('unlock');
    } catch (e) {
      message.error(e.message || '锁定失败');
    }
  };

  const filteredList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return list;
    return list.filter((row) => {
      const parts = [
        row.title,
        row.account,
        row.username,
        row.phone,
        row.url,
        row.notes,
      ].map((x) => String(x ?? '').toLowerCase());
      return parts.some((s) => s.includes(q));
    });
  }, [list, searchText]);

  const openCreate = () => {
    setEditing(null);
    setEntryPasswordAntiAutofill(true);
    setEntryPasswordFieldNonce((n) => n + 1);
    setModalOpen(true);
  };

  const openEdit = (record) => {
    setEditing(record);
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    try {
      await form.validateFields();
      const values = mergeFormEntryValues(form);
      if (!values.title) {
        message.error('标题不能为空');
        return;
      }
      if (!values.password) {
        message.error('密码不能为空');
        return;
      }
      if (editing) {
        await updatePassword(editing.id, values);
        message.success('已保存');
      } else {
        await createPassword(values);
        message.success('已添加');
      }
      setModalOpen(false);
      load();
    } catch (e) {
      if (e?.errorFields) return;
      message.error(e.message || '保存失败');
    }
  };

  const handleDelete = (record, { closeModal = false } = {}) => {
    modal.confirm({
      title: '确认删除',
      content: `确定删除「${record.title}」吗？`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await deletePassword(record.id);
          message.success('已删除');
          if (closeModal) {
            setModalOpen(false);
            setEditing(null);
          }
          load();
        } catch (e) {
          message.error(e.message || '删除失败');
        }
      },
    });
  };

  const copyText = async (text, label) => {
    if (!text) {
      message.warning('无内容可复制');
      return;
    }
    try {
      await navigator.clipboard.writeText(String(text));
      message.success(`${label}已复制到剪贴板`);
    } catch {
      message.error('复制失败，请检查浏览器权限');
    }
  };

  const columns = [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      align: 'center',
      ellipsis: true,
    },
    {
      title: '帐号',
      dataIndex: 'account',
      key: 'account',
      align: 'center',
      ellipsis: true,
      render: (v, record) => (
        <Space size={4} align="center" style={{ width: '100%', justifyContent: 'center' }}>
          {isLoginFlag(record.login_use_account) ? (
            <LoginKeyImg className="login-key-mark" title="登录方式：帐号" />
          ) : null}
          <span style={{ minWidth: 0 }}>
            {v ? (
              <span
                className="username-copy-cell"
                onClick={(e) => {
                  e.stopPropagation();
                  copyText(v, '帐号');
                }}
                title="点击复制"
              >
                {v}
              </span>
            ) : null}
          </span>
        </Space>
      ),
    },
    {
      title: '用户名',
      dataIndex: 'username',
      key: 'username',
      align: 'center',
      ellipsis: true,
      render: (v, record) => (
        <Space size={4} align="center" style={{ width: '100%', justifyContent: 'center' }}>
          {isLoginFlag(record.login_use_username) ? (
            <LoginKeyImg className="login-key-mark" title="登录方式：用户名" />
          ) : null}
          <span style={{ minWidth: 0 }}>
            {v ? (
              <span
                className="username-copy-cell"
                onClick={(e) => {
                  e.stopPropagation();
                  copyText(v, '用户名');
                }}
                title="点击复制"
              >
                {v}
              </span>
            ) : null}
          </span>
        </Space>
      ),
    },
    {
      title: '手机',
      dataIndex: 'phone',
      key: 'phone',
      align: 'center',
      ellipsis: true,
      render: (v, record) => (
        <Space size={4} align="center" style={{ width: '100%', justifyContent: 'center' }}>
          {isLoginFlag(record.login_use_phone) ? (
            <LoginKeyImg className="login-key-mark" title="登录方式：手机" />
          ) : null}
          <span style={{ minWidth: 0 }}>
            {v ? (
              <span
                className="username-copy-cell"
                onClick={(e) => {
                  e.stopPropagation();
                  copyText(v, '手机');
                }}
                title="点击复制"
              >
                {v}
              </span>
            ) : null}
          </span>
        </Space>
      ),
    },
    {
      title: '密码',
      dataIndex: 'password',
      key: 'password',
      align: 'center',
      render: (_v, record) => (
        <span
          className="password-reveal"
          title="悬停显示明文，点击复制"
          onClick={(e) => {
            e.stopPropagation();
            copyText(record.password, '密码');
          }}
        >
          <span className="password-reveal__masked">
            {maskPassword(record.password)}
          </span>
          <span className="password-reveal__plain">
            {record.password}
          </span>
        </span>
      ),
    },
    {
      title: '网址',
      dataIndex: 'url',
      key: 'url',
      align: 'center',
      ellipsis: true,
      render: (v) =>
        v ? (
          <a href={v} target="_blank" rel="noopener noreferrer">
            {v}
          </a>
        ) : null,
    },
    {
      title: '备注',
      dataIndex: 'notes',
      key: 'notes',
      align: 'center',
      ellipsis: true,
      render: (v) => v || null,
    },
    {
      title: '更新时间',
      dataIndex: 'updated_at',
      key: 'updated_at',
      align: 'center',
      ellipsis: true,
      sorter: (a, b) =>
        new Date(a.updated_at || 0).getTime() -
        new Date(b.updated_at || 0).getTime(),
      defaultSortOrder: 'descend',
      render: (v) => (
        <span style={{ whiteSpace: 'nowrap' }}>
          {formatUpdatedAt(v)}
        </span>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 80,
      fixed: 'right',
      align: 'center',
      render: (_, record) => (
        <Button
          type="link"
          size="small"
          icon={<EditOutlined />}
          onClick={() => openEdit(record)}
        >
          编辑
        </Button>
      ),
    },
  ];

  if (phase === 'boot') {
    return (
      <>
        <div className="sci-fi-bg" aria-hidden />
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Spin size="large" tip="连接中...">
            <div style={{ minHeight: 96, width: '100%' }} />
          </Spin>
        </div>
      </>
    );
  }

  if (phase === 'connerror') {
    return (
      <>
        <div className="sci-fi-bg" aria-hidden />
        <div className="app-shell" style={{ textAlign: 'center' }}>
          <Text type="danger" style={{ display: 'block', marginBottom: 8 }}>
            无法连接后端 API（请先启动 npm run dev 或 node server）
          </Text>
          <Button type="primary" onClick={() => window.location.reload()}>
            刷新重试
          </Button>
        </div>
      </>
    );
  }

  if (phase === 'setup') {
    return <VaultEntry mode="setup" onSuccess={handleVaultSuccess} />;
  }

  if (phase === 'unlock') {
    return <VaultEntry mode="unlock" onSuccess={handleVaultSuccess} />;
  }

  return (
    <>
      <div className="sci-fi-bg" aria-hidden />
      <div className="app-shell">
        <div className="status-strip">
          <Tag className="sci-fi-tag">本地链路 · ONLINE</Tag>
          <Tag className="sci-fi-tag--violet">存储引擎 · SQLite</Tag>
          <Tag className="sci-fi-tag">API 往返 · {pingMs} ms</Tag>
          <Tag className="sci-fi-tag">加密 · PBKDF2 + AES-256-GCM</Tag>
        </div>

        <Card variant="borderless" className="sci-fi-glass-card">
          <div className="app-main-stack">
            <Space
              align="center"
              className="app-main-header-row"
              style={{
                width: '100%',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 3,
              }}
            >
              <div>
                <Title level={3} className="sci-fi-title">
                  VAULT / 密码管理
                </Title>
                <div className="sci-fi-subtitle">
                  <Text type="secondary">本地 SQLite · server/passwords.db</Text>
                </div>
              </div>
              <Space wrap>
                <Input.Search
                  allowClear
                  className="app-main-search"
                  placeholder="搜索标题、帐号、用户名、手机、网址、备注"
                  style={{ width: 220 }}
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onSearch={setSearchText}
                />
                <Button icon={<LockOutlined />} onClick={handleLock}>
                  锁定
                </Button>
                <Button
                  type="primary"
                  className="sci-fi-primary-btn"
                  icon={<PlusOutlined />}
                  onClick={openCreate}
                >
                  新增条目
                </Button>
              </Space>
            </Space>

            <div className="app-main-table-wrap">
              <Table
                rowKey="id"
                loading={loading}
                columns={columns}
                dataSource={filteredList}
                pagination={false}
                rowHoverable={false}
                scroll={{ x: 'max-content', y: tableScrollY }}
              />
            </div>
          </div>
        </Card>

        <Modal
          title={editing ? '编辑条目' : '新增条目'}
          open={modalOpen}
          onCancel={() => setModalOpen(false)}
          destroyOnHidden
          centered
          width={640}
          footer={
            <div className="entry-modal-footer">
              <div className="entry-modal-footer__start">
                {editing ? (
                  <Button
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => handleDelete(editing, { closeModal: true })}
                  >
                    删除此条目
                  </Button>
                ) : null}
              </div>
              <Space className="entry-modal-footer__actions">
                <Button onClick={() => setModalOpen(false)}>取消</Button>
                <Button type="primary" onClick={handleSubmit}>
                  保存
                </Button>
              </Space>
            </div>
          }
        >
        <Form
          form={form}
          layout="horizontal"
          labelCol={{ flex: '0 0 88px' }}
          wrapperCol={{ flex: '1 1 auto' }}
          labelAlign="left"
          colon={false}
          style={{ marginTop: 4 }}
          autoComplete="off"
          key={editing ? `edit-${editing.id}` : 'create-entry'}
        >
          <Form.Item
            name="title"
            label="标题"
            rules={[{ required: true, message: '请输入标题' }]}
          >
            <Input placeholder="例如：GitHub" autoComplete="off" />
          </Form.Item>
          <Form.Item label="帐号">
            <Space.Compact className="entry-field-compact" block>
              <Form.Item name="account" noStyle initialValue="">
                <Input
                  placeholder="可选"
                  autoComplete="off"
                  name="entry-account"
                />
              </Form.Item>
              <Form.Item
                name="login_use_account"
                valuePropName="checked"
                noStyle
                initialValue={false}
              >
                <KeyLoginToggle />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="用户名">
            <Space.Compact className="entry-field-compact" block>
              <Form.Item name="username" noStyle initialValue="">
                <Input placeholder="可选" autoComplete="off" name="entry-username" />
              </Form.Item>
              <Form.Item
                name="login_use_username"
                valuePropName="checked"
                noStyle
                initialValue={false}
              >
                <KeyLoginToggle />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="手机">
            <Space.Compact className="entry-field-compact" block>
              <Form.Item name="phone" noStyle initialValue="">
                <Input placeholder="可选" autoComplete="off" name="entry-phone" />
              </Form.Item>
              <Form.Item
                name="login_use_phone"
                valuePropName="checked"
                noStyle
                initialValue={false}
              >
                <KeyLoginToggle />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item
            key={editing ? `password-edit-${editing.id}` : `password-create-${entryPasswordFieldNonce}`}
            name="password"
            label="密码"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password
              placeholder="请输入密码"
              autoComplete="off"
              name={editing ? 'entry-password-edit' : `entry-password-new-${entryPasswordFieldNonce}`}
              readOnly={!editing && entryPasswordAntiAutofill}
              onFocus={() => {
                if (!editing) setEntryPasswordAntiAutofill(false);
              }}
              data-lpignore="true"
              data-1p-ignore
              data-form-type="other"
            />
          </Form.Item>
          <Form.Item name="url" label="网址">
            <Input placeholder="https://..." autoComplete="off" />
          </Form.Item>
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={3} placeholder="可选" autoComplete="off" />
          </Form.Item>
        </Form>
        </Modal>
      </div>
    </>
  );
}

