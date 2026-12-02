const translations = {
  en: {
    alarmTitle: 'Quick Alarm — alarm ringing', alarmHeading: 'Your alarm is ringing',
    alarmSource: 'This reminder is from Quick Alarm & Reminder.',
    closeStops: 'Stop the alarms below, or close this window to stop all ringing alarms.',
    stopAll: 'Stop all ringing alarms', showAlarm: 'Show ringing alarms',
    stoppedHint: 'The alarm has stopped. You can leave this window open or close it when convenient.',
    allStopped: 'All alarms stopped', actionFailed: 'Could not stop the alarm. Please try again.',
    language: 'Language', countdown: 'Countdown', time: 'At a time',
    minutes: 'Minutes (e.g. 15)', label: 'Label (e.g. Drink some water)',
    sound: 'Play sound', add: 'Set alarm', active: 'Active alarms',
    empty: 'No alarms yet', cancel: 'Cancel', stop: 'Stop', ringing: 'Ringing',
    defaultLabel: 'Time is up', invalidMinutes: 'Enter a number of minutes greater than 0.',
    invalidTime: 'Choose a time.', minuteUnit: ' min',
    soundHint: 'Rings for 15 seconds, pauses for 3 seconds, and repeats until stopped.'
  },
  vi: {
    alarmTitle: 'Quick Alarm — đang báo thức', alarmHeading: 'Đã đến giờ hẹn',
    alarmSource: 'Lời nhắc này đến từ Quick Alarm & Reminder.',
    closeStops: 'Tắt từng báo thức bên dưới, hoặc đóng cửa sổ này để tắt tất cả chuông đang kêu.',
    stopAll: 'Tắt tất cả chuông đang kêu', showAlarm: 'Xem báo thức đang kêu',
    stoppedHint: 'Chuông đã tắt. Bạn có thể để cửa sổ này mở hoặc đóng khi thuận tiện.',
    allStopped: 'Đã tắt tất cả chuông', actionFailed: 'Chưa tắt được báo thức. Vui lòng thử lại.',
    language: 'Ngôn ngữ', countdown: 'Đếm ngược', time: 'Mốc giờ',
    minutes: 'Số phút (vd: 15)', label: 'Nhãn (vd: Đứng dậy uống nước)',
    sound: 'Bật chuông', add: 'Đặt báo thức', active: 'Báo thức đang hoạt động',
    empty: 'Chưa có báo thức nào', cancel: 'Hủy', stop: 'Tắt chuông', ringing: 'Đang báo',
    defaultLabel: 'Hết giờ hẹn', invalidMinutes: 'Vui lòng nhập số phút lớn hơn 0.',
    invalidTime: 'Vui lòng chọn mốc giờ.', minuteUnit: ' phút',
    soundHint: 'Chuông kêu 15 giây, nghỉ 3 giây và lặp lại đến khi tắt.'
  }
};
function translate(language, key) {
  return (translations[language] || translations.en)[key] || key;
}
