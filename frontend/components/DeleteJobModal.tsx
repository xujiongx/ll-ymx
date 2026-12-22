import { Button, Group, Modal, Text } from "@mantine/core";

type Props = {
  opened: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export function DeleteJobModal({ opened, onClose, onConfirm }: Props) {
  return (
    <Modal opened={opened} onClose={onClose} title="删除任务" centered size="sm">
      <Text size="sm" mb="lg">
        确定删除这条任务记录？
      </Text>
      <Group justify="flex-end" gap="sm">
        <Button variant="default" onClick={onClose}>
          取消
        </Button>
        <Button color="red" onClick={onConfirm}>
          删除
        </Button>
      </Group>
    </Modal>
  );
}