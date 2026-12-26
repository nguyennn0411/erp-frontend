/** In-app notifications. One text per kind sent by the API; details and the actor are shown on lines of their own. */
export const viNotifications = {
  notice: {
    title: "Thông báo", open: "Thông báo ({count} chưa đọc)", empty: "Chưa có thông báo nào", emptyUnread: "Đã đọc hết", unreadOnly: "Chỉ chưa đọc", readAll: "Đánh dấu đã đọc hết", more: "Xem thêm",
    isNew: "Bạn có {count} thông báo mới", view: "Xem", unread: "Chưa đọc", due: "Hạn {date}", other: "Có cập nhật mới",
    kinds: {
      TASK_ASSIGNED: "Bạn được giao việc", TASK_RESCHEDULED: "Việc của bạn đổi hạn", TASK_CANCELLED: "Việc đã bị hủy", TASK_BLOCKED: "Việc bị kẹt", TASK_UNBLOCKED: "Việc của bạn đã làm được",
      TASKS_IMPORTED: "Bạn được giao {count} việc từ file Excel",
      QC_REQUESTED: "Có việc chờ bạn QC", APPROVAL_REQUESTED: "Có việc chờ bạn duyệt", TASK_RETURNED: "Việc bị trả lại, cần sửa", TASK_APPROVED: "Việc đã được duyệt", TASK_DONE: "Việc đã hoàn tất",
      HANDOFF_SENT: "Có bàn giao chờ bạn nhận", HANDOFF_ACCEPTED: "Bàn giao đã được nhận", HANDOFF_RETURNED: "Bàn giao bị trả lại, cần sửa", HANDOFF_WITHDRAWN: "Bàn giao đã thu hồi, bạn không cần nhận nữa",
      HANDOFF_SUPERSEDED: "Ngừng dùng bản {version}: phòng khác báo lỗi, sẽ có bản mới",
      ISSUE_ASSIGNED: "Bạn có lỗi cần sửa", ISSUE_RECHECK: "Lỗi đã sửa, chờ bạn kiểm tra lại", ISSUE_REOPENED: "Lỗi vẫn chưa đúng, cần sửa tiếp", ISSUE_CLOSED: "Lỗi đã được đóng", ISSUE_WAIVED: "Lỗi được bỏ qua, không sửa",
      ISSUE_ESCALATED: "Sự cố cần bạn xử lý",
      C2_QUESTION: "Có câu hỏi về sản phẩm", C2_ANSWERED: "Câu hỏi của bạn đã có trả lời", C2_SUBMITTED: "C2 chờ duyệt", C2_APPROVED: "C2 đã duyệt, các phòng làm được", C2_REJECTED: "C2 bị trả lại",
      C2_REOPENED: "C2 mở lại, việc liên quan tạm dừng", C3_SUBMITTED: "C3 chờ duyệt", C3_WEB_APPROVED: "Đã duyệt đăng web, chờ quyết định ra mắt", C3_ADS_APPROVED: "Đã duyệt chạy Ads, chờ quyết định ra mắt",
      LAUNCH_GO: "Quyết định: bán và chạy Ads", LAUNCH_GO_ORGANIC: "Quyết định: bán, chưa chạy Ads", LAUNCH_HOLD: "Quyết định: tạm hoãn ra mắt", LAUNCH_NO_GO: "Quyết định: không bán",
      LAUNCH_REVOKED: "Quyết định ra mắt bị hủy vì một mục C3 không còn đạt",
      CHANGE_PROPOSED: "Thay đổi chờ duyệt", CHANGE_TASK: "Dữ liệu đã đổi, bạn cần cập nhật", CHANGE_APPROVED: "Dữ liệu sản phẩm đã đổi", CHANGE_CRITICAL: "Thay đổi nghiêm trọng: giá, checkout hoặc quảng cáo",
      CHANGE_REJECTED: "Thay đổi của bạn bị từ chối",
      DAILY_REMINDER: "Việc của bạn hôm nay", TEAM_REMINDER: "Cả đội đang trễ",
      SLA_LATE: "Quá hạn SLA, cần bạn xử lý", SLA_LATE_MANY: "{count} việc quá hạn SLA, cần bạn xử lý", SLA_LATE_TEAM: "Việc trong đội quá hạn SLA", SLA_LATE_TEAM_MANY: "{count} việc trong đội quá hạn SLA",
    },
    sla: "{sla}: đã chờ quá {limit} {unit}", waitsFor: "Đang chờ {person}",
    counts: { overdue: "{count} việc quá hạn", soon: "{count} việc đến hạn", check: "{count} việc chờ bạn kiểm", receive: "{count} bàn giao chờ nhận", issues: "{count} lỗi cần sửa" },
  },
};
