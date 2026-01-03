/**
 * Icon Mapping - Maps Material Icon names to HugeIcon components
 * This abstraction allows easy migration between icon libraries
 */

import {
    // Navigation & UI
    Home01Icon,
    Settings01Icon,
    Menu01Icon,
    Cancel01Icon,
    Add01Icon,
    Remove01Icon,
    Search01Icon,
    ArrowLeft01Icon,
    ArrowRight01Icon,
    ArrowUp01Icon,
    ArrowDown01Icon,
    MoreVerticalIcon,
    MoreHorizontalIcon,
    RefreshIcon,
    Loading01Icon,
    CheckmarkCircle01Icon,
    Alert02Icon,
    InformationCircleIcon,
    HelpCircleIcon,

    // Communication
    Message01Icon,
    MessageAdd01Icon,
    Call02Icon,

    // Users & Contacts
    User02Icon,
    UserGroup02Icon,
    UserAdd02Icon,

    // Files & Documents
    Folder01Icon,
    FolderOpenIcon,
    File01Icon,
    FileAddIcon,
    Upload01Icon,
    Download01Icon,
    CloudIcon,
    CloudUploadIcon,

    // Finance
    Wallet01Icon,
    MoneyBag01Icon,
    CreditCardIcon,
    Invoice01Icon,
    ArrowHorizontalIcon,
    ChartLineData02Icon,
    StarIcon,
    Store01Icon,

    // Health & Wellbeing
    FavouriteIcon,
    Brain01Icon,
    Award01Icon,
    Dumbbell01Icon,
    Medicine01Icon,
    BookOpen01Icon,
    PlaylistIcon,
    PlayCircle02Icon,

    // Time & Calendar
    Clock01Icon,
    Calendar01Icon,
    TimeScheduleIcon,

    // Security & Privacy
    Shield01Icon,
    SquareLock01Icon,
    SquareUnlock01Icon,
    Key01Icon,
    EyeIcon,
    ViewOffIcon,

    // Status & Feedback
    CheckmarkBadge01Icon,
    AlertDiamondIcon,
    Notification01Icon,
    NotificationOff01Icon,
    MuteIcon,

    // Weather & Environment
    Sun01Icon,
    Moon01Icon,
    Wifi01Icon,
    WifiOffIcon,

    // Misc
    Globe02Icon,
    LanguageSkillIcon,
    Flag01Icon,
    Location05Icon,
    Delete01Icon,
    Edit01Icon,
    Copy01Icon,
    FloppyDiskIcon,
    Share01Icon,
    Link01Icon,
    TextIcon,
    Tag01Icon,
    GridViewIcon,
    ListViewIcon,
    FilterIcon,
    SortingAZ01Icon,
    Sent02Icon,
} from '@hugeicons/core-free-icons';
import type { IconSvgElement } from '@hugeicons/react';

/**
 * Maps Material Design icon names to HugeIcon components (IconSvgElement)
 */
export const ICON_MAP: Record<string, IconSvgElement> = {
    // Navigation
    home: Home01Icon,
    settings: Settings01Icon,
    menu: Menu01Icon,
    close: Cancel01Icon,
    add: Add01Icon,
    add_circle: Add01Icon,
    remove: Remove01Icon,
    search: Search01Icon,
    arrow_back: ArrowLeft01Icon,
    arrow_forward: ArrowRight01Icon,
    arrow_upward: ArrowUp01Icon,
    arrow_downward: ArrowDown01Icon,
    chevron_left: ArrowLeft01Icon,
    chevron_right: ArrowRight01Icon,
    expand_more: ArrowDown01Icon,
    expand_less: ArrowUp01Icon,
    more_vert: MoreVerticalIcon,
    more_horiz: MoreHorizontalIcon,
    refresh: RefreshIcon,
    sync: Loading01Icon,

    // Status
    check: CheckmarkBadge01Icon,
    check_circle: CheckmarkCircle01Icon,
    error: AlertDiamondIcon,
    error_outline: AlertDiamondIcon,
    warning: Alert02Icon,
    info: InformationCircleIcon,
    help: HelpCircleIcon,
    help_outline: HelpCircleIcon,

    // Communication
    chat: Message01Icon,
    forum: Message01Icon,
    message: Message01Icon,
    chat_bubble: Message01Icon,
    chat_bubble_outline: Message01Icon,
    comment: MessageAdd01Icon,
    phone: Call02Icon,
    call: Call02Icon,
    send: Sent02Icon,

    // Users
    person: User02Icon,
    group: UserGroup02Icon,
    person_add: UserAdd02Icon,

    // Files & Documents
    folder: Folder01Icon,
    folder_special: Folder01Icon,
    folder_open: FolderOpenIcon,
    description: File01Icon,
    file_copy: File01Icon,
    note_add: FileAddIcon,
    cloud: CloudIcon,
    cloud_upload: CloudUploadIcon,
    cloud_download: Download01Icon,
    cloud_off: WifiOffIcon,
    upload: Upload01Icon,
    file_download: Download01Icon,

    // Documents (types)
    badge: File01Icon,
    credit_card: CreditCardIcon,

    // Finance
    account_balance_wallet: Wallet01Icon,
    wallet: Wallet01Icon,
    attach_money: MoneyBag01Icon,
    payments: Invoice01Icon,
    currency_exchange: ArrowHorizontalIcon,
    compare_arrows: ArrowHorizontalIcon,
    trending_up: ChartLineData02Icon,
    account_balance: Store01Icon,
    receipt: Invoice01Icon,
    receipt_long: Invoice01Icon,
    star: StarIcon,
    savings: MoneyBag01Icon,

    // Health & Wellbeing
    favorite: FavouriteIcon,
    favorite_border: FavouriteIcon,
    heart_broken: FavouriteIcon,
    psychology: Brain01Icon,
    mood: FavouriteIcon,
    mood_bad: AlertDiamondIcon,
    sentiment_satisfied: FavouriteIcon,
    sentiment_neutral: InformationCircleIcon,
    sentiment_very_dissatisfied: AlertDiamondIcon,
    self_improvement: Medicine01Icon,
    fitness_center: Dumbbell01Icon,
    spa: Medicine01Icon,
    local_library: BookOpen01Icon,
    article: BookOpen01Icon,
    play_circle: PlayCircle02Icon,
    play_arrow: PlayCircle02Icon,
    video_library: PlaylistIcon,
    battery_alert: Alert02Icon,

    // Time
    schedule: Clock01Icon,
    access_time: Clock01Icon,
    calendar_today: Calendar01Icon,
    event: Calendar01Icon,
    history: TimeScheduleIcon,
    timeline: TimeScheduleIcon,

    // Security
    security: Shield01Icon,
    shield: Shield01Icon,
    lock: SquareLock01Icon,
    lock_open: SquareUnlock01Icon,
    vpn_key: Key01Icon,
    visibility: EyeIcon,
    visibility_off: ViewOffIcon,

    // Notifications
    notifications: Notification01Icon,
    notifications_active: Notification01Icon,
    notifications_off: NotificationOff01Icon,
    volume_off: MuteIcon,

    // Emergency / SOS
    emergency: Alert02Icon,
    emergency_share: Alert02Icon,
    sos: Alert02Icon,

    // Theme
    brightness_auto: Sun01Icon,
    light_mode: Sun01Icon,
    dark_mode: Moon01Icon,

    // Language & Translate
    language: Globe02Icon,
    translate: LanguageSkillIcon,

    // General Actions
    edit: Edit01Icon,
    delete: Delete01Icon,
    delete_forever: Delete01Icon,
    content_copy: Copy01Icon,
    save: FloppyDiskIcon,
    share: Share01Icon,
    link: Link01Icon,

    // Account
    manage_accounts: Settings01Icon,
    person_outline: User02Icon,

    // Categories & Tags
    category: Tag01Icon,
    label: Tag01Icon,
    flag: Flag01Icon,

    // Layout
    grid_view: GridViewIcon,
    list: ListViewIcon,
    tune: FilterIcon,
    sort: SortingAZ01Icon,

    // Misc
    location_on: Location05Icon,
    place: Location05Icon,
    notes: TextIcon,
    leaderboard: ChartLineData02Icon,
    emoji_events: Award01Icon,

    // Storage
    storage: CloudIcon,

    // Online status
    wifi: Wifi01Icon,
    wifi_off: WifiOffIcon,
};

/**
 * Get HugeIcon data for a Material icon name
 * Falls back to InformationCircleIcon if not found
 */
export function getIcon(name: string): IconSvgElement {
    return ICON_MAP[name] || InformationCircleIcon;
}

/**
 * Check if an icon mapping exists
 */
export function hasIcon(name: string): boolean {
    return name in ICON_MAP;
}

export default ICON_MAP;
