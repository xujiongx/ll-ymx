import { NavLink, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { LineChart, MessageSquare, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import type { ReactNode } from "react";

type Props = {
  activeTool: "rank";
  collapsed: boolean;
  onToggleCollapsed: () => void;
};

function RailNavItem({
  label,
  icon,
  collapsed,
  active,
  disabled,
}: {
  label: string;
  icon: ReactNode;
  collapsed: boolean;
  active?: boolean;
  disabled?: boolean;
}) {
  const link = (
    <NavLink
      label={collapsed ? undefined : label}
      leftSection={icon}
      active={active}
      disabled={disabled}
      variant="subtle"
      color="gray"
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      classNames={{
        root: disabled ? "tool-nav-link tool-nav-link--soon" : "tool-nav-link",
        section: collapsed ? "tool-nav-link-section--solo" : undefined,
      }}
    />
  );

  if (collapsed) {
    return (
      <Tooltip label={label} position="right" withArrow offset={8}>
        {link}
      </Tooltip>
    );
  }

  return link;
}

export function ToolboxRail({ activeTool, collapsed, onToggleCollapsed }: Props) {
  return (
    <Stack gap="lg" h="100%" className="toolbox-rail-inner">
      <span className="brand">
        {collapsed ? (
          <Tooltip label="AmazonBox" position="right" withArrow offset={8}>
            <span className="brand-mark" aria-hidden="true">
              AB
            </span>
          </Tooltip>
        ) : (
          <>
            <span className="brand-mark" aria-hidden="true">
              AB
            </span>
            <span className="brand-text">
              <Text fw={700} size="sm" c="white" component="span" display="block">
                AmazonBox
              </Text>
              <Text size="xs" className="brand-subtitle" component="span" display="block">
                亚马逊工具盒子
              </Text>
            </span>
          </>
        )}
      </span>

      <Stack gap={4} component="nav" aria-label="工具导航" className="toolbox-rail-nav">
        <RailNavItem
          label="自然位检索"
          icon={<Search size={16} strokeWidth={2} />}
          collapsed={collapsed}
          active={activeTool === "rank"}
        />
        <RailNavItem
          label="评论分析"
          icon={<MessageSquare size={16} strokeWidth={2} />}
          collapsed={collapsed}
          disabled
        />
        <RailNavItem
          label="竞品监控"
          icon={<LineChart size={16} strokeWidth={2} />}
          collapsed={collapsed}
          disabled
        />
      </Stack>

      <Tooltip label={collapsed ? "展开侧栏" : "收起侧栏"} position="right" withArrow offset={8}>
        <UnstyledButton
          type="button"
          className="rail-collapse-btn"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? "展开侧栏" : "收起侧栏"}
        >
          {collapsed ? <PanelLeftOpen size={18} strokeWidth={2} /> : <PanelLeftClose size={18} strokeWidth={2} />}
        </UnstyledButton>
      </Tooltip>
    </Stack>
  );
}