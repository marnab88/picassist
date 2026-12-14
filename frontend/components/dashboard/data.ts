/**
 * Sample activity shown until the business's WhatsApp number is connected,
 * tailored to the industry chosen at signup so the dashboard feels like theirs.
 */
export type Who = 'customer' | 'pia' | 'you';
export type ChatMsg = { from: Who; text: string; time: string };
export type Convo = {
  id: string; name: string; phone: string; status: 'pia' | 'human' | 'booked' | 'lead';
  unread: number; time: string; msgs: ChatMsg[];
};
export type Booking = { id: string; name: string; phone: string; service: string; day: 'Today' | 'Tomorrow' | 'Yesterday'; time: string; status: 'confirmed' | 'reminded' | 'pending' | 'completed' };
export type Lead = { id: string; name: string; phone: string; interest: string; source: 'WhatsApp' | 'Website chat' | 'Google Maps' | 'Instagram'; when: string; status: 'new' | 'contacted' | 'won' | 'lost' };

const SERVICES: Record<string, [string, string, string]> = {
  clinic: ['Dental check-up', 'Teeth cleaning', 'Root canal consultation'],
  salon: ['Haircut and styling', 'Hair spa', 'Bridal makeup trial'],
  gym: ['Free trial session', 'Personal training', 'Morning yoga batch'],
  coaching: ['Demo class', 'Counselling call', 'Weekend batch'],
  real_estate: ['Site visit', '2BHK enquiry', 'Home loan call'],
  restaurant: ['Table for 4', 'Birthday party booking', 'Bulk lunch order'],
  home_services: ['AC service', 'Plumbing visit', 'Deep cleaning'],
  garage: ['Car general service', 'Bike service', 'Wheel alignment'],
  other: ['Consultation', 'Enquiry call', 'Store visit'],
};

const PRICES: Record<string, string> = {
  clinic: '₹500', salon: '₹450', gym: 'free', coaching: 'free', real_estate: 'free', restaurant: '₹0 advance',
  home_services: '₹599', garage: '₹1,999', other: '₹300',
};

export function servicesFor(industry: string) {
  return SERVICES[industry] || SERVICES.other;
}

export function sampleData(industry: string, business: string) {
  const [s1, s2, s3] = servicesFor(industry);
  const price = PRICES[industry] || PRICES.other;
  const biz = business || 'our business';

  const convos: Convo[] = [
    {
      id: 'c1', name: 'Rahul Verma', phone: '+91 98765 43210', status: 'booked', unread: 0, time: '8:42 pm',
      msgs: [
        { from: 'customer', text: `Hi, is ${s1.toLowerCase()} available tomorrow?`, time: '8:40 pm' },
        { from: 'pia', text: `Hi Rahul! Yes 😊 ${s1} at ${biz} is ${price === 'free' ? 'free' : price}. Tomorrow I have 11:00 am, 4:30 pm and 6:00 pm free. Which works for you?`, time: '8:40 pm' },
        { from: 'customer', text: '4:30 works', time: '8:41 pm' },
        { from: 'pia', text: `Booked ✅ ${s1}, tomorrow at 4:30 pm. I'll remind you 2 hours before. Reply CANCEL anytime to change it.`, time: '8:42 pm' },
      ],
    },
    {
      id: 'c2', name: 'Sneha Iyer', phone: '+91 99876 12345', status: 'human', unread: 2, time: '8:15 pm',
      msgs: [
        { from: 'customer', text: `I booked ${s2.toLowerCase()} last week but was charged twice. Can someone check?`, time: '8:12 pm' },
        { from: 'pia', text: `I'm sorry about that, Sneha. I've flagged this for the team and someone will reply here shortly.`, time: '8:12 pm' },
        { from: 'customer', text: 'Ok please do it today', time: '8:15 pm' },
      ],
    },
    {
      id: 'c3', name: 'Amit Patel', phone: '+91 90040 55678', status: 'lead', unread: 0, time: '7:58 pm',
      msgs: [
        { from: 'customer', text: 'kitna charge hai?', time: '7:57 pm' },
        { from: 'pia', text: `${s1}: ${price}. ${s3}: price depends on the details, the team will share an exact quote. Kya main aapke liye time book karoon?`, time: '7:57 pm' },
        { from: 'customer', text: 'Abhi nahi, baad me batata hu', time: '7:58 pm' },
        { from: 'pia', text: 'Koi baat nahi! Main aapka number save kar rahi hoon, team aapko kal call karegi. 🙏', time: '7:58 pm' },
      ],
    },
    {
      id: 'c4', name: 'Fatima Khan', phone: '+91 98200 11223', status: 'pia', unread: 0, time: '6:30 pm',
      msgs: [
        { from: 'customer', text: 'What are your timings on Sunday?', time: '6:29 pm' },
        { from: 'pia', text: `We're open on Sunday too. Would you like me to book ${s1.toLowerCase()} for you?`, time: '6:30 pm' },
      ],
    },
    {
      id: 'c5', name: 'Karan Mehta', phone: '+91 97654 33221', status: 'booked', unread: 0, time: '11:05 am',
      msgs: [
        { from: 'customer', text: `Need ${s3.toLowerCase()} this week`, time: '11:03 am' },
        { from: 'pia', text: 'Sure! Thursday 12:00 pm or Friday 5:00 pm?', time: '11:03 am' },
        { from: 'customer', text: 'Friday', time: '11:04 am' },
        { from: 'pia', text: `Done ✅ ${s3}, Friday 5:00 pm. Payment link: upi://pay?pa=business@upi`, time: '11:05 am' },
      ],
    },
  ];

  const bookings: Booking[] = [
    { id: 'b1', name: 'Ananya Das', phone: '+91 98111 22334', service: s1, day: 'Today', time: '10:30 am', status: 'completed' },
    { id: 'b2', name: 'Vikram Singh', phone: '+91 98222 33445', service: s2, day: 'Today', time: '12:00 pm', status: 'reminded' },
    { id: 'b3', name: 'Pooja Nair', phone: '+91 98333 44556', service: s1, day: 'Today', time: '5:30 pm', status: 'confirmed' },
    { id: 'b4', name: 'Rohan Gupta', phone: '+91 98444 55667', service: s3, day: 'Today', time: '7:00 pm', status: 'pending' },
    { id: 'b5', name: 'Rahul Verma', phone: '+91 98765 43210', service: s1, day: 'Tomorrow', time: '4:30 pm', status: 'confirmed' },
    { id: 'b6', name: 'Meera Joshi', phone: '+91 98555 66778', service: s2, day: 'Tomorrow', time: '6:00 pm', status: 'confirmed' },
    { id: 'b7', name: 'Arjun Rao', phone: '+91 98666 77889', service: s1, day: 'Yesterday', time: '3:00 pm', status: 'completed' },
  ];

  const leads: Lead[] = [
    { id: 'l1', name: 'Amit Patel', phone: '+91 90040 55678', interest: s1, source: 'WhatsApp', when: 'Today, 7:58 pm', status: 'new' },
    { id: 'l2', name: 'Neha Kapoor', phone: '+91 91234 56780', interest: s3, source: 'Website chat', when: 'Today, 2:14 pm', status: 'new' },
    { id: 'l3', name: 'Suresh Reddy', phone: '+91 92345 67891', interest: s2, source: 'Google Maps', when: 'Yesterday, 9:40 pm', status: 'contacted' },
    { id: 'l4', name: 'Divya Menon', phone: '+91 93456 78902', interest: s1, source: 'Instagram', when: 'Yesterday, 11:20 am', status: 'won' },
    { id: 'l5', name: 'Imran Shaikh', phone: '+91 94567 89013', interest: s3, source: 'WhatsApp', when: '2 days ago', status: 'contacted' },
    { id: 'l6', name: 'Priyanka Bose', phone: '+91 95678 90124', interest: s2, source: 'WhatsApp', when: '3 days ago', status: 'lost' },
  ];

  const week = [18, 24, 21, 30, 27, 35, 29];
  return { convos, bookings, leads, week };
}

export const LANGS = ['English', 'Hindi', 'Hinglish', 'Marathi', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Bengali', 'Gujarati', 'Arabic'];

export const PLAN_INFO: Record<string, { name: string; price: string; replies: string }> = {
  starter: { name: 'Starter', price: '₹1,299', replies: '600 AI replies / month' },
  growth: { name: 'Growth', price: '₹3,499', replies: '2,500 AI replies / month' },
  pro: { name: 'Pro', price: '₹8,999', replies: '7,000 AI replies / month' },
};

export const INDUSTRY_LABEL: Record<string, string> = {
  clinic: 'Clinic', salon: 'Salon / spa', gym: 'Gym / yoga', coaching: 'Coaching', real_estate: 'Real estate',
  restaurant: 'Restaurant', home_services: 'Home services', garage: 'Garage', other: 'Business',
};
