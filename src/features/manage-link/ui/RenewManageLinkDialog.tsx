"use client";

import { Button, Dialog, SheetActions } from "@/shared/ui";

/**
 * C03-n 관리 링크 새로 받기 확인. 되돌릴 수 없어서 센터 모달로 한 번 더 물어요.
 * 「새로 받기」를 누른 순간 옛 링크는 바로 막혀요. 관리 링크를 다시 보여 주는 기능은 없어요(서버엔 해시만 있어요).
 */
export function RenewManageLinkDialog({ open, renewing, onRenew, onClose }: {
  open: boolean;
  renewing: boolean;
  onRenew: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={() => !renewing && onClose()} title={"관리 링크를\n새로 받을까요?"} description="옛 링크는 바로 막혀요">
      <SheetActions>
        <Button variant="secondary" onClick={onClose} disabled={renewing}>취소</Button>
        <Button variant="destructive" onClick={onRenew} aria-disabled={renewing}>{renewing ? "받는 중" : "새로 받기"}</Button>
      </SheetActions>
    </Dialog>
  );
}
