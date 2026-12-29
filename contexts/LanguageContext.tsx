'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

type Language = 'en' | 'gu';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const translations = {
  en: {
    // Dashboard
    'dashboard.title': "Ramani's Café Admin",
    'dashboard.orders': 'Orders',
    'dashboard.todayOrders': "Today's Orders",
    'dashboard.todayRevenue': "Today's Revenue",
    'dashboard.pendingOrders': 'Pending Orders',
    'dashboard.pendingBills': 'Pending Bills',
    'dashboard.settledBills': 'Settled Bills',
    'dashboard.unsettledBills': 'Unsettled Bills',
    'dashboard.fiveMonthSales': 'Sales - Last 5 Months',
    'dashboard.fiveMonthSalesDesc': 'Monthly total of settled bills, after discount',
    'dashboard.revenue': 'Revenue',
    'dashboard.avgBillValue': 'Avg Bill Value',
    'dashboard.avgBillValueDesc': 'After discount',
    'dashboard.fiveMonthAvgBill': 'Average Bill Value - Last 5 Months',
    'dashboard.fiveMonthAvgBillDesc': 'Monthly revenue divided by bill count, after discount',
    'dashboard.billCount': '{count} bills',
    'dashboard.billDistribution': 'Bill Value Distribution',
    'dashboard.billDistributionDesc': 'Last month vs this month, after discount. Box = middle 50% of bills, line = median',
    'dashboard.median': 'Median',
    'dashboard.middleHalf': 'Middle 50%',
    'dashboard.range': 'Range',
    'dashboard.aboveAxis': '{count} above ₹{value}',

    // Order Status
    'status.pending': 'Pending',
    'status.confirmed': 'Confirmed',
    'status.preparing': 'Preparing',
    'status.ready': 'Ready',
    'status.served': 'Served',
    'status.billRequested': 'Bill Requested',
    'status.paid': 'Paid',
    'status.cancelled': 'Cancelled',

    // Actions
    'actions.settle': 'Settle Bill',
    'actions.settling': 'Settling...',
    'actions.print': 'Print Bill',
    'actions.delete': 'Delete',
    'actions.deleting': 'Deleting...',
    'actions.cancel': 'Cancel',
    'actions.confirm': 'Confirm',

    // Table
    'table.number': 'Table',
    'table.time': 'Time',
    'table.items': 'Items',
    'table.total': 'Total',
    'table.status': 'Status',

    // Bill
    'bill.id': 'Bill ID',
    'bill.subtotal': 'Subtotal',
    'bill.tax': 'Tax',
    'bill.total': 'Total',
    'bill.settledAt': 'Settled At',

    // Notifications
    'notif.newOrder': 'New Order',
    'notif.waiterCalled': 'Waiter Called',
    'notif.itemsOrdered': 'item(s) ordered',
    'notif.customerNeeds': 'Customer needs assistance',

    // Common
    'common.loading': 'Loading...',
    'common.noData': 'No data available',
    'common.refresh': 'Refresh',
    'common.language': 'Language',

    // Live Orders
    'liveOrders.title': 'Live Orders',
    'liveOrders.subtitle': 'Real-time order management and billing',
    'liveOrders.newOrders': 'New Orders',
    'liveOrders.settleBill': 'Settle Bill',
    'liveOrders.pastBills': 'Past Bills',
    'liveOrders.noNewOrders': 'No new orders',
    'liveOrders.noOpenOrders': 'No open orders',
    'liveOrders.showAccepted': 'Show Accepted orders',
    'liveOrders.noBillsToSettle': 'No bills to settle',
    'liveOrders.noPastBills': 'No past bills',
    'liveOrders.markAsReady': 'Accept Order',
    'liveOrders.accepting': 'Accepting...',
    'liveOrders.marking': 'Marking...',
    'liveOrders.order': 'Order',
    'liveOrders.orders': 'orders',
    'liveOrders.item': 'Item',
    'liveOrders.qty': 'Qty',
    'liveOrders.price': 'Price',
    'liveOrders.note': 'Note',
    'liveOrders.billSummary': 'Bill Summary',
    'liveOrders.appDiscount': 'App Discount (10%)',
    'liveOrders.finalAmount': 'Final Amount',

    // Admin Order
    'adminOrder.createOrder': 'Create Order',
    'adminOrder.adminOrder': 'Admin Order',
    'adminOrder.assignTo': 'Assign order to',
    'adminOrder.orderItems': 'Order Items',
    'adminOrder.noItems': 'No items added yet',
    'adminOrder.specialInstructions': 'Special instructions (optional)',

    // Order Edit
    'orderEdit.editOrder': 'Edit Order',
    'orderEdit.items': 'Order Items',
    'orderEdit.noItems': 'No items in order',
    'orderEdit.specialInstructions': 'Special instructions',
    'orderEdit.addItems': 'Add Items',
    'orderEdit.searchItems': 'Search items...',
    'orderEdit.hideMenu': 'Hide Menu',
    'orderEdit.discounts': 'Discounts',
    'orderEdit.applyDiscount': 'Apply 10% Discount',
    'orderEdit.removeAppDiscount': 'Remove 10% App Discount',
    'orderEdit.customDiscount': 'Custom Discount Amount',
    'orderEdit.summary': 'Summary',
    'orderEdit.saveChanges': 'Save Changes',

    // Voice ordering
    'voice.editBill': 'Voice Edit Bill',
    'voice.speak': 'Speak a command',
    'voice.stop': 'Stop recording',
    'voice.listening': 'Listening... tap stop when done',
    'voice.placeholder': 'Tap the mic and speak, or type a command (English, हिंदी, ગુજરાતી)',
    'voice.send': 'Send',
    'voice.unsupported': 'Microphone is not available on this device. You can type commands instead.',
    'voice.lastCommand': 'Last command',
    'voice.undo': 'Undo',
    'voice.whichItem': 'Which item did you mean',
    'voice.notOnMenu': 'Not found on the menu',
    'voice.nothingUnderstood': 'No order changes understood',
    'voice.failed': 'Voice command failed',
    'voice.noAudio': 'No audio was recorded. Please try again.',
    'voice.noSpeech': "Didn't hear any speech. Please try again, a little closer to the mic.",
    'voice.preparing': 'Preparing recording...',
    'voice.understanding': 'Understanding your command...',
    'voice.micDenied': 'Could not access the microphone. Please allow microphone permission.',
    'voice.previewNotSaved': 'Preview only - changes are not saved until you commit.',
    'voice.billChanged': 'This bill was changed by someone else. The preview has been updated with the latest orders - please review and commit again.',
    'voice.commitFailed': 'Failed to save changes',
    'voice.newOrder': 'New order',
    'voice.edited': 'Edited',
    'voice.orderRemoved': 'Will be deleted',
    'voice.orderNumber': 'Order',
    'voice.emptyBill': 'This bill has no open orders. Speak a command to add items.',
    'voice.commit': 'Commit Changes',

    // Manual item picker
    'manual.addManually': 'Add Manually',
    'manual.add': 'Add',

    // Common
    'common.cancel': 'Cancel',

    // Brand
    'brand.tagline': 'Authentic South Indian Café',
    'brand.pureVeg.line1': 'Pure',
    'brand.pureVeg.line2': 'Vegetarian',

    // MRP items (no app discount)
    'banner.discount10Alt': '10% off on every order placed via this app. Auto-applied when you settle your bill.',
    'banner.milletRagiDosaAlt': 'Millet Ragi Masala Dosa',
    'banner.kumbakonamCoffeeAlt': 'New: Naturally sweetened Kumbakonam Filter Coffee, ₹50. Sugar-free, sweetened with monk fruit.',
    'banner.idiyappamKurmaAlt': 'Weekend special: Idiyappam Kurma, ₹120.',
    'banner.chakkaraPongalAlt': 'Bestseller: Chakkara Pongal, ₹80. Made with jaggery, ghee and cashews.',
    'menu.backToTop': 'Back to top',
    'mrp.note': 'MRP item · discount not applicable',
    'mrp.chip': 'MRP',
    'mrp.formLabel': 'MRP item (no discount)',
    'mrp.itemsExcluded': 'MRP items (no discount)',
    'mrp.excludedFromDiscount': 'Discount does not apply to MRP items',

    // Diner order status toasts
    'orderToast.ready': 'Order #{n} has been accepted!',
    'dinerStatus.accepted': 'Accepted',

    // Kitchen View
    'kitchen.title': 'Kitchen View',
    'kitchen.subtitle': 'All items to prepare across open orders',
    'kitchen.allCategories': 'All categories',
    'kitchen.categories': 'Categories',
    'kitchen.itemQty': 'Item × Qty',
    'kitchen.tableOrder': 'Table : Order',
    'kitchen.chipLabel': 'T{table} : #{n}',
    'kitchen.adminShort': 'Admin',
    'kitchen.legendNew': 'New – tap to accept',
    'kitchen.legendAccepted': 'Accepted',
    'kitchen.noItems': 'No items to prepare',
    'kitchen.noItemsInCategory': 'No items to prepare in the selected categories',
    'kitchen.acceptFailed': 'Failed to accept order',

    // Navigation
    'nav.dashboard': 'Dashboard',
    'nav.liveOrders': 'Live Orders',
    'nav.kitchenView': 'Kitchen View',
    'nav.orders': 'Orders',
    'nav.menu': 'Menu Management',
    'nav.tables': 'QR Codes & Tables',
    'nav.settings': 'Settings',
    'nav.signOut': 'Sign Out',
  },
  gu: {
    // Dashboard
    'dashboard.title': 'રમણીઝ કૅફે એડમિન',
    'dashboard.orders': 'ઓર્ડર્સ',
    'dashboard.todayOrders': 'આજના ઓર્ડર્સ',
    'dashboard.todayRevenue': 'આજની આવક',
    'dashboard.pendingOrders': 'બાકી ઓર્ડર્સ',
    'dashboard.pendingBills': 'બાકી બિલ્સ',
    'dashboard.settledBills': 'ચૂકવેલા બિલ્સ',
    'dashboard.unsettledBills': 'બાકી બિલ્સ',
    'dashboard.fiveMonthSales': 'વેચાણ - છેલ્લા 5 મહિના',
    'dashboard.fiveMonthSalesDesc': 'ચૂકવેલા બિલ્સનો માસિક કુલ, ડિસ્કાઉન્ટ પછી',
    'dashboard.revenue': 'આવક',
    'dashboard.avgBillValue': 'સરેરાશ બિલ મૂલ્ય',
    'dashboard.avgBillValueDesc': 'ડિસ્કાઉન્ટ પછી',
    'dashboard.fiveMonthAvgBill': 'સરેરાશ બિલ મૂલ્ય - છેલ્લા 5 મહિના',
    'dashboard.fiveMonthAvgBillDesc': 'માસિક આવક ભાગ્યા બિલ સંખ્યા, ડિસ્કાઉન્ટ પછી',
    'dashboard.billCount': '{count} બિલ',
    'dashboard.billDistribution': 'બિલ મૂલ્યનું વિતરણ',
    'dashboard.billDistributionDesc': 'ગયો મહિનો અને આ મહિનો, ડિસ્કાઉન્ટ પછી. બોક્સ = વચ્ચેના 50% બિલ, રેખા = મધ્યક',
    'dashboard.median': 'મધ્યક',
    'dashboard.middleHalf': 'વચ્ચેના 50%',
    'dashboard.range': 'શ્રેણી',
    'dashboard.aboveAxis': '₹{value} થી વધુ {count}',

    // Order Status
    'status.pending': 'બાકી',
    'status.confirmed': 'કન્ફર્મ',
    'status.preparing': 'તૈયાર થઈ રહ્યું છે',
    'status.ready': 'તૈયાર',
    'status.served': 'પીરસાયેલ',
    'status.billRequested': 'બિલ માગ્યું',
    'status.paid': 'ચૂકવાયેલ',
    'status.cancelled': 'રદ',

    // Actions
    'actions.settle': 'બિલ ચૂકવો',
    'actions.settling': 'ચૂકવી રહ્યા છીએ...',
    'actions.print': 'બિલ છાપો',
    'actions.delete': 'કાઢી નાખો',
    'actions.deleting': 'કાઢી રહ્યા છીએ...',
    'actions.cancel': 'રદ કરો',
    'actions.confirm': 'કન્ફર્મ કરો',

    // Table
    'table.number': 'ટેબલ',
    'table.time': 'સમય',
    'table.items': 'વસ્તુઓ',
    'table.total': 'કુલ',
    'table.status': 'સ્ટેટસ',

    // Bill
    'bill.id': 'બિલ આઈડી',
    'bill.subtotal': 'સબટોટલ',
    'bill.tax': 'ટેક્સ',
    'bill.total': 'કુલ',
    'bill.settledAt': 'ચૂકવ્યાનો સમય',

    // Notifications
    'notif.newOrder': 'નવો ઓર્ડર',
    'notif.waiterCalled': 'વેઈટર બોલાવ્યો',
    'notif.itemsOrdered': 'વસ્તુઓ ઓર્ડર કરી',
    'notif.customerNeeds': 'ગ્રાહકને મદદ જોઈએ છે',

    // Common
    'common.loading': 'લોડ થઈ રહ્યું છે...',
    'common.noData': 'કોઈ ડેટા નથી',
    'common.refresh': 'રિફ્રેશ',
    'common.language': 'ભાષા',

    // Live Orders
    'liveOrders.title': 'લાઈવ ઓર્ડર્સ',
    'liveOrders.subtitle': 'રિયલ-ટાઈમ ઓર્ડર મેનેજમેન્ટ અને બિલિંગ',
    'liveOrders.newOrders': 'નવા ઓર્ડર્સ',
    'liveOrders.settleBill': 'બિલ ચૂકવો',
    'liveOrders.pastBills': 'પાછલા બિલ્સ',
    'liveOrders.noNewOrders': 'કોઈ નવા ઓર્ડર્સ નથી',
    'liveOrders.noOpenOrders': 'કોઈ ખુલ્લા ઓર્ડર્સ નથી',
    'liveOrders.showAccepted': 'સ્વીકારેલા ઓર્ડર્સ બતાવો',
    'liveOrders.noBillsToSettle': 'ચૂકવવા માટે કોઈ બિલ્સ નથી',
    'liveOrders.noPastBills': 'કોઈ પાછલા બિલ્સ નથી',
    'liveOrders.markAsReady': 'ઓર્ડર સ્વીકારો',
    'liveOrders.accepting': 'સ્વીકારી રહ્યા છીએ...',
    'liveOrders.marking': 'માર્ક કરી રહ્યા છીએ...',
    'liveOrders.order': 'ઓર્ડર',
    'liveOrders.orders': 'ઓર્ડર્સ',
    'liveOrders.item': 'વસ્તુ',
    'liveOrders.qty': 'જથ્થો',
    'liveOrders.price': 'કિંમત',
    'liveOrders.note': 'નોંધ',
    'liveOrders.billSummary': 'બિલ સારાંશ',
    'liveOrders.appDiscount': 'એપ ડિસ્કાઉન્ટ (10%)',
    'liveOrders.finalAmount': 'અંતિમ રકમ',

    // Admin Order
    'adminOrder.createOrder': 'ઓર્ડર બનાવો',
    'adminOrder.adminOrder': 'એડમિન ઓર્ડર',
    'adminOrder.assignTo': 'ઓર્ડર આને સોંપો',
    'adminOrder.orderItems': 'ઓર્ડર વસ્તુઓ',
    'adminOrder.noItems': 'હજી સુધી કોઈ વસ્તુઓ ઉમેરાયેલ નથી',
    'adminOrder.specialInstructions': 'વિશેષ સૂચનાઓ (વૈકલ્પિક)',

    // Order Edit
    'orderEdit.editOrder': 'ઓર્ડર એડિટ કરો',
    'orderEdit.items': 'ઓર્ડર વસ્તુઓ',
    'orderEdit.noItems': 'ઓર્ડરમાં કોઈ વસ્તુઓ નથી',
    'orderEdit.specialInstructions': 'વિશેષ સૂચનાઓ',
    'orderEdit.addItems': 'વસ્તુઓ ઉમેરો',
    'orderEdit.searchItems': 'વસ્તુઓ શોધો...',
    'orderEdit.hideMenu': 'મેનુ છુપાવો',
    'orderEdit.discounts': 'ડિસ્કાઉન્ટ',
    'orderEdit.applyDiscount': '10% ડિસ્કાઉન્ટ લાગુ કરો',
    'orderEdit.removeAppDiscount': '10% એપ ડિસ્કાઉન્ટ દૂર કરો',
    'orderEdit.customDiscount': 'કસ્ટમ ડિસ્કાઉન્ટ રકમ',
    'orderEdit.summary': 'સારાંશ',
    'orderEdit.saveChanges': 'ફેરફારો સાચવો',

    // Voice ordering
    'voice.editBill': 'અવાજથી બિલ એડિટ કરો',
    'voice.speak': 'કમાન્ડ બોલો',
    'voice.stop': 'રેકોર્ડિંગ બંધ કરો',
    'voice.listening': 'સાંભળી રહ્યા છીએ... પૂરું થાય ત્યારે સ્ટોપ દબાવો',
    'voice.placeholder': 'માઇક દબાવીને બોલો, અથવા કમાન્ડ લખો (English, हिंदी, ગુજરાતી)',
    'voice.send': 'મોકલો',
    'voice.unsupported': 'આ ડિવાઇસ પર માઇક્રોફોન ઉપલબ્ધ નથી. તમે કમાન્ડ લખી શકો છો.',
    'voice.lastCommand': 'છેલ્લો કમાન્ડ',
    'voice.undo': 'પાછું કરો',
    'voice.whichItem': 'તમે કઈ વસ્તુ કહેવા માંગતા હતા',
    'voice.notOnMenu': 'મેનુમાં મળ્યું નથી',
    'voice.nothingUnderstood': 'ઓર્ડરમાં કોઈ ફેરફાર સમજાયો નહીં',
    'voice.failed': 'વોઇસ કમાન્ડ નિષ્ફળ ગયો',
    'voice.noAudio': 'કોઈ અવાજ રેકોર્ડ થયો નથી. ફરી પ્રયાસ કરો.',
    'voice.noSpeech': 'કોઈ બોલતું સંભળાયું નહીં. માઇકની થોડા નજીકથી ફરી પ્રયાસ કરો.',
    'voice.preparing': 'રેકોર્ડિંગ તૈયાર થઈ રહ્યું છે...',
    'voice.understanding': 'તમારો કમાન્ડ સમજી રહ્યા છીએ...',
    'voice.micDenied': 'માઇક્રોફોન ઍક્સેસ થઈ શક્યો નહીં. કૃપા કરીને માઇક્રોફોનની પરવાનગી આપો.',
    'voice.previewNotSaved': 'ફક્ત પ્રિવ્યૂ - કમિટ કરો ત્યાં સુધી ફેરફારો સચવાતા નથી.',
    'voice.billChanged': 'આ બિલ બીજા કોઈએ બદલ્યું છે. પ્રિવ્યૂ નવા ઓર્ડર્સ સાથે અપડેટ થયો છે - કૃપા કરીને તપાસીને ફરી કમિટ કરો.',
    'voice.commitFailed': 'ફેરફારો સાચવવામાં નિષ્ફળ',
    'voice.newOrder': 'નવો ઓર્ડર',
    'voice.edited': 'એડિટ થયેલ',
    'voice.orderRemoved': 'કાઢી નાખવામાં આવશે',
    'voice.orderNumber': 'ઓર્ડર',
    'voice.emptyBill': 'આ બિલમાં કોઈ ખુલ્લા ઓર્ડર નથી. વસ્તુઓ ઉમેરવા કમાન્ડ બોલો.',
    'voice.commit': 'ફેરફારો કમિટ કરો',

    // Manual item picker
    'manual.addManually': 'જાતે ઉમેરો',
    'manual.add': 'ઉમેરો',

    // Common
    'common.cancel': 'રદ કરો',

    // Brand
    'brand.tagline': 'અસલ દક્ષિણ ભારતીય કૅફે',
    'brand.pureVeg.line1': 'શુદ્ધ',
    'brand.pureVeg.line2': 'શાકાહારી',

    // MRP items (no app discount)
    'banner.discount10Alt': 'આ એપ દ્વારા આપેલ દરેક ઓર્ડર પર 10% ડિસ્કાઉન્ટ. બિલ ચૂકવતી વખતે આપમેળે લાગુ થશે.',
    'banner.milletRagiDosaAlt': 'મિલેટ રાગી મસાલા ઢોસા',
    'banner.kumbakonamCoffeeAlt': 'નવું: કુદરતી રીતે મીઠી કુંભકોણમ ફિલ્ટર કોફી, ₹50. શુગર-ફ્રી, મોન્ક ફ્રૂટથી મીઠી.',
    'banner.idiyappamKurmaAlt': 'વીકેન્ડ સ્પેશિયલ: ઇડિયપ્પમ કુરમા, ₹120.',
    'banner.chakkaraPongalAlt': 'બેસ્ટસેલર: ચક્કરા પોંગલ, ₹80. ગોળ, ઘી અને કાજુથી બનેલ.',
    'menu.backToTop': 'ઉપર જાઓ',
    'mrp.note': 'MRP વસ્તુ · ડિસ્કાઉન્ટ લાગુ નથી',
    'mrp.chip': 'MRP',
    'mrp.formLabel': 'MRP વસ્તુ (ડિસ્કાઉન્ટ નહીં)',
    'mrp.itemsExcluded': 'MRP વસ્તુઓ (ડિસ્કાઉન્ટ નહીં)',
    'mrp.excludedFromDiscount': 'MRP વસ્તુઓ પર ડિસ્કાઉન્ટ લાગુ નથી',

    // Diner order status toasts
    'orderToast.ready': 'ઓર્ડર #{n} સ્વીકારાયો છે!',
    'dinerStatus.accepted': 'સ્વીકૃત',

    // Kitchen View
    'kitchen.title': 'કિચન વ્યૂ',
    'kitchen.subtitle': 'ખુલ્લા ઓર્ડર્સમાં બનાવવાની બધી વસ્તુઓ',
    'kitchen.allCategories': 'બધી કેટેગરી',
    'kitchen.categories': 'કેટેગરી',
    'kitchen.itemQty': 'વસ્તુ × જથ્થો',
    'kitchen.tableOrder': 'ટેબલ : ઓર્ડર',
    'kitchen.chipLabel': 'ટેબલ {table} : #{n}',
    'kitchen.adminShort': 'એડમિન',
    'kitchen.legendNew': 'નવો – સ્વીકારવા ટેપ કરો',
    'kitchen.legendAccepted': 'સ્વીકૃત',
    'kitchen.noItems': 'બનાવવા માટે કોઈ વસ્તુઓ નથી',
    'kitchen.noItemsInCategory': 'પસંદ કરેલી કેટેગરીમાં બનાવવા માટે કોઈ વસ્તુઓ નથી',
    'kitchen.acceptFailed': 'ઓર્ડર સ્વીકારવામાં નિષ્ફળ',

    // Navigation
    'nav.dashboard': 'ડેશબોર્ડ',
    'nav.liveOrders': 'લાઈવ ઓર્ડર્સ',
    'nav.kitchenView': 'કિચન વ્યૂ',
    'nav.orders': 'ઓર્ડર્સ',
    'nav.menu': 'મેનુ મેનેજમેન્ટ',
    'nav.tables': 'QR કોડ અને ટેબલ્સ',
    'nav.settings': 'સેટિંગ્સ',
    'nav.signOut': 'સાઇન આઉટ',
  },
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');

  // Load saved language preference
  useEffect(() => {
    const saved = localStorage.getItem('language') as Language;
    if (saved && (saved === 'en' || saved === 'gu')) {
      setLanguageState(saved);
    }
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('language', lang);
  };

  const t = (key: string): string => {
    return translations[language][key as keyof typeof translations.en] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return context;
}
