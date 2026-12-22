-- Demo data: two made-up companies with a month of tickets.
--
-- 1. First create the demo accounts:  npm run demo:accounts
-- 2. Then run this file once in Supabase's SQL editor.
-- 3. Then let the real AI sort the tickets:  npm run demo:sort
--
-- Every person, company and message here is invented. The history is written
-- straight into the tables, because the normal functions can't write in the
-- past. The audit log shows these rows on the day that this file was run.

begin;

create temp table demo_people (email text, slug text, role public.member_role, full_name text) on commit drop;
insert into demo_people values
  ('admin@demo.thedeskpilot.net',        'kandy-connect', 'admin',       'Sanduni Jayasinghe'),
  ('leader@demo.thedeskpilot.net',       'kandy-connect', 'team_leader', 'Ruwan Silva'),
  ('agent1@demo.thedeskpilot.net',       'kandy-connect', 'agent',       'Kasun Fernando'),
  ('agent2@demo.thedeskpilot.net',       'kandy-connect', 'agent',       'Priya Nadarajah'),
  ('customer1@demo.thedeskpilot.net',    'kandy-connect', 'customer',    'Nimal Perera'),
  ('customer2@demo.thedeskpilot.net',    'kandy-connect', 'customer',    'Fathima Rizvi'),
  ('customer3@demo.thedeskpilot.net',    'kandy-connect', 'customer',    'Tharshini Kumar'),
  ('crafts-admin@demo.thedeskpilot.net', 'ceylon-crafts', 'admin',       'Dilani Wickramasinghe'),
  ('crafts-agent@demo.thedeskpilot.net', 'ceylon-crafts', 'agent',       'Amal Gunawardena'),
  -- The same person is a customer of both companies.
  ('customer1@demo.thedeskpilot.net',    'ceylon-crafts', 'customer',    'Nimal Perera');

create temp table demo_articles (slug text, title text, body text) on commit drop;
insert into demo_articles values
  ('kandy-connect', 'How to restart your router', 'Switch the router off at the wall. Wait 30 seconds and switch it on again. Wait 3 minutes until the light called "Internet" is green. If it is red or off after that, send us a photo of the lights.'),
  ('kandy-connect', 'Internet is slow', 'First restart the router. Then test the speed at speedtest.net with one device connected and nothing else running. Do this near the router. Send us the result and the time of the test.'),
  ('kandy-connect', 'How to read your bill', 'A bill has three parts: the monthly package, extra data, and tax. Extra data is charged only after your package data is used. The first bill can be higher, because it includes the days before your first full month.'),
  ('kandy-connect', 'Charged twice', 'Sometimes a bank shows a payment twice while it is being processed. If both payments are still there after 3 working days, send us the date, the amount and the last 4 digits of the card. Never send the whole card number.'),
  ('kandy-connect', 'Moving to a new house', 'Tell us the new address at least 7 days before you move. We check if the area is covered and then arrange a visit. You can keep the same router and the same account.'),
  ('ceylon-crafts', 'Delivery times', 'Orders inside Sri Lanka usually arrive in 3 to 5 working days. You get a message with a tracking number when the parcel leaves our shop.'),
  ('ceylon-crafts', 'Something arrived broken', 'Keep the box and the packing. Send us a photo of the item and of the box within 7 days, together with your order number.');

-- Each line is one ticket. "days" and "at" say when it was reported, and
-- "answered" how many minutes later the first reply came (empty: not yet).
create temp table demo_tickets (
  slug text, days integer, at time, customer text, category text, priority public.ticket_priority,
  status public.ticket_status, agent text, answered integer, late integer, stars integer,
  subject text, body text, reply text, thanks text, note text, comment text
) on commit drop;
insert into demo_tickets values
  ('kandy-connect', 27, '09:12', 'customer1', 'Service not working', 'urgent', 'closed', 'agent1', 18, 0, 5, 'No internet since this morning', 'The red light is on and nothing works. I work from home.', 'I am sorry about this. Please switch the router off for 30 seconds and on again, and tell me the colour of the Internet light.', 'It is green now, thank you!', null, 'Very fast help'),
  ('kandy-connect', 26, '14:40', 'customer2', 'Bill or payment', 'medium', 'closed', 'agent2', 95, 0, 4, 'Bill is higher than last month', 'My bill is Rs. 1,450 higher this month. I did not change anything.', 'I checked your account. You used all of your package data on the 19th, and the rest is extra data. I can explain how to see your data use.', 'I understand now.', null, null),
  ('kandy-connect', 24, '10:05', 'customer3', 'Question', 'low', 'closed', 'agent2', 210, 0, 5, 'முகவரி மாற்றம்', 'நான் அடுத்த மாதம் புதிய வீட்டிற்கு செல்கிறேன். என் இணைப்பை மாற்ற முடியுமா?', 'வணக்கம். ஆம், முடியும். புதிய முகவரியை குறைந்தது 7 நாட்களுக்கு முன் அனுப்புங்கள்.', 'நன்றி, அனுப்புகிறேன்.', null, null),
  ('kandy-connect', 23, '19:30', 'customer1', 'Service not working', 'high', 'closed', 'agent1', 340, 1, 2, 'Very slow every evening', 'After 7 pm I cannot watch anything. This happens every day.', 'Sorry for the late reply. Please test the speed near the router tonight and send me the result.', 'It is 2 Mbps. I pay for 50.', 'Many people in this street have the same problem. I told the network team.', 'I waited the whole night for an answer'),
  ('kandy-connect', 21, '08:20', 'customer2', 'Order or delivery', 'high', 'closed', 'agent2', 60, 0, 4, 'Router has not arrived', 'You told me the new router would come on Monday. It is Wednesday.', 'I am sorry. The parcel is at the Peradeniya office, and they will call you today.', 'It came, thanks.', null, null),
  ('kandy-connect', 20, '11:15', 'customer1', 'Bill or payment', 'medium', 'closed', 'agent2', 120, 0, 5, 'Paid twice by mistake', 'My card was charged two times for the same bill.', 'Please wait 3 working days. If both payments are still there, send me the date, the amount and the last 4 digits of the card.', 'One of them disappeared today. Thank you.', null, 'Clear answer'),
  ('kandy-connect', 18, '07:50', 'customer3', 'Service not working', 'urgent', 'closed', 'agent1', 25, 0, 5, 'Clinic has no connection', 'We are a small clinic and cannot open our patient list. Please help quickly.', 'I am calling you now, and a technician is on the way.', 'Working again. Thank you for the quick help.', 'Cable was cut by road work.', 'Saved our day'),
  ('kandy-connect', 17, '16:00', 'customer2', 'Question', 'low', 'closed', 'agent2', 400, 0, 4, 'Student package?', 'Do you have a cheaper package for students?', 'Not at the moment, but I passed your question to our team.', 'Okay, thanks.', null, null),
  ('kandy-connect', 15, '13:25', 'customer1', 'Service not working', 'high', 'closed', 'agent1', 75, 0, 4, 'WiFi eka ain wenawa', 'WiFi eka hama vinadi 10n 10ta witharama ain wenawa. Mokada karanne?', 'Samawenna. Router eka off karala thappara 30k inna, aye on karanna. Eeta passe kohomada kiyala kiyanna.', 'Dan hari, thanks.', null, null),
  ('kandy-connect', 13, '09:45', 'customer3', 'Bill or payment', 'medium', 'closed', 'agent2', 700, 1, 2, 'Still charged after I cancelled', 'I cancelled the TV package in October and you still take the money!', 'I am sorry. I can see the request from October, and I asked the billing team to check it.', 'Please hurry, this is the second month.', 'The cancellation was never entered. Billing is correcting it.', 'Slow, and it was your mistake'),
  ('kandy-connect', 12, '18:10', 'customer2', 'Service not working', 'urgent', 'closed', 'agent1', 95, 1, 3, 'ඉන්ටර්නෙට් නැහැ', 'උදේ ඉඳන් ඉන්ටර්නෙට් නැහැ. මගේ දුවට ඔන්ලයින් විභාගයක් තියෙනවා.', 'සමාවෙන්න. කරුණාකර රවුටරය තත්පර 30ක් ඕෆ් කරලා ආයෙත් ඔන් කරන්න.', 'දැන් හරි. ස්තූතියි.', null, null),
  ('kandy-connect', 10, '10:30', 'customer1', 'Question', 'low', 'closed', 'agent2', 180, 0, 5, 'Change my phone number', 'Please change the phone number on my account.', 'Of course. Please send the new number, and I will change it.', 'Done, thanks!', null, null),
  ('kandy-connect',  9, '15:05', 'customer3', 'Order or delivery', 'medium', 'closed', 'agent2', 150, 0, 4, 'Wrong cable in the box', 'The router came with a short cable. I ordered the 10 metre one.', 'Sorry about that. We are sending the right one today.', 'Received it.', null, null),
  ('kandy-connect',  6, '08:35', 'customer2', 'Service not working', 'high', 'solved', 'agent1', 40, 0, 5, 'Phone line is dead', 'There is no sound when I pick up the phone.', 'Thank you for telling us. Our technician can come this afternoon.', 'He fixed it. Great service.', null, 'The technician was very kind'),
  ('kandy-connect',  5, '12:20', 'customer1', 'Bill or payment', 'medium', 'solved', 'agent2', 110, 0, 4, 'Need a bill for my office', 'Can you send my November bill with my company name on it?', 'Yes. Please send the exact company name and address.', 'Got it, thank you.', null, null),
  ('kandy-connect',  4, '20:15', 'customer3', 'Service not working', 'high', 'solved', 'agent1', 55, 0, null, 'இணையம் மெதுவாக உள்ளது', 'இரண்டு நாட்களாக இணையம் மிகவும் மெதுவாக உள்ளது.', 'மன்னிக்கவும். ரவுட்டரை 30 விநாடிகள் அணைத்து மீண்டும் இயக்குங்கள்.', 'இப்போது சரியாக உள்ளது.', null, null),
  ('kandy-connect',  3, '11:40', 'customer2', 'Question', 'low', 'solved', 'agent2', 240, 0, 5, 'Opening hours in Kandy', 'Is your Kandy office open on Saturday?', 'Yes, from 9 am to 1 pm.', 'Perfect.', null, null),
  ('kandy-connect',  2, '09:00', 'customer1', 'Bill or payment', 'medium', 'waiting', 'agent2', 90, 0, null, 'Refund for two days without internet', 'We had no internet for two days. Will I get some money back?', 'I am sorry about those two days. Which dates were they? I will ask the billing team.', null, 'A refund needs the team leader to agree.', null),
  ('kandy-connect',  1, '17:30', 'customer3', 'Service not working', 'high', 'waiting', 'agent1', 45, 0, null, 'Router light is orange', 'The light is orange and the internet stops sometimes.', 'Please send me a photo of all the lights on the router.', null, null, null),
  ('kandy-connect',  0, '00:00', 'customer2', 'Question', 'low', 'new', 'agent2', null, 0, null, 'Can I pause my package?', 'I am travelling for two months. Can I stop the package until I am back?', null, null, null, null),
  ('kandy-connect',  0, '00:00', 'customer1', 'Bill or payment', 'medium', 'new', 'agent2', null, 0, null, 'බිලේ වැරැද්දක්', 'මම දැනටමත් ගෙවපු බිල ආයෙත් ඇවිත් තියෙනවා. කරුණාකර බලන්න.', null, null, null, null),
  ('ceylon-crafts', 16, '10:10', 'customer1', 'Order or delivery', 'high', 'closed', 'crafts-agent', 130, 0, 5, 'Mask arrived broken', 'The wooden mask I ordered has a crack on one side.', 'I am very sorry. Please send a photo of the mask and the box, with your order number.', 'The new one is beautiful.', null, 'Thank you for sending a new one'),
  ('ceylon-crafts',  8, '14:00', 'customer1', 'Question', 'low', 'closed', 'crafts-agent', 300, 0, 4, 'Do you send to Jaffna?', 'I want to send a gift to my friend in Jaffna.', 'Yes, it usually takes 3 to 5 working days.', 'Great.', null, null),
  ('ceylon-crafts',  1, '09:30', 'customer1', 'Order or delivery', 'medium', 'waiting', 'crafts-agent', 70, 0, null, 'Where is my batik order?', 'I ordered a batik cloth last week and have no tracking number.', 'Sorry about that. Can you send me your order number?', null, null, null);

do $$
declare
  v_missing text;
  v_slug text;
  v_company uuid;
  v_admin uuid;
  v_customer uuid;
  v_agent uuid;
  v_ticket uuid;
  v_start timestamptz;
  v_reply timestamptz;
  t record;
begin
  if exists (select 1 from public.companies where slug in (select slug from demo_people)) then
    raise exception 'The demo companies are already here';
  end if;
  select string_agg(distinct p.email, ', ') into v_missing
  from demo_people p where not exists (select 1 from auth.users u where u.email = p.email);
  if v_missing is not null then
    raise exception 'Create these accounts first: %', v_missing;
  end if;

  foreach v_slug in array array['kandy-connect', 'ceylon-crafts'] loop
    select u.id into v_admin from demo_people p join auth.users u on u.email = p.email
    where p.slug = v_slug and p.role = 'admin';
    -- The audit log takes the person's name from here.
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin)::text, true);

    -- A new company gets its categories and reply rules by itself.
    insert into public.companies (name, slug) values (initcap(replace(v_slug, '-', ' ')), v_slug)
    returning id into v_company;
    insert into public.memberships (company_id, user_id, role, full_name)
    select v_company, u.id, p.role, p.full_name
    from demo_people p join auth.users u on u.email = p.email where p.slug = v_slug;
    insert into public.articles (company_id, title, body, is_public)
    select v_company, title, body, true from demo_articles where slug = v_slug;

    -- agent1 repairs things. Everybody else gets the other categories.
    insert into public.agent_categories (company_id, category_id, user_id)
    select v_company, c.id, u.id
    from public.categories c, demo_people p join auth.users u on u.email = p.email
    where c.company_id = v_company and p.slug = v_slug and p.role = 'agent'
      and (v_slug = 'ceylon-crafts' or (p.email like 'agent1@%') = (c.name = 'Service not working'));

    for t in
      select d.*, row_number() over (order by d.days desc, d.at) as number,
        (select name.full_name from demo_people name where name.slug = d.slug and name.email = d.customer || '@demo.thedeskpilot.net') as customer_name,
        (select name.full_name from demo_people name where name.slug = d.slug and name.email = d.agent || '@demo.thedeskpilot.net') as agent_name
      from demo_tickets d where d.slug = v_slug order by number
    loop
      select id into v_customer from auth.users where email = t.customer || '@demo.thedeskpilot.net';
      select id into v_agent from auth.users where email = t.agent || '@demo.thedeskpilot.net';
      -- Times are in Sri Lanka. Tickets of today were reported a few minutes ago.
      v_start := case when t.days = 0 then now() - interval '5 minutes'
        else ((now() at time zone 'Asia/Colombo')::date - t.days + t.at) at time zone 'Asia/Colombo' end;
      v_reply := v_start + make_interval(mins => t.answered);
      perform set_config('request.jwt.claims', json_build_object('sub', v_customer)::text, true);

      insert into public.tickets (
        company_id, number, subject, status, customer_id, assigned_to, assigned_at, category_id, priority,
        created_at, updated_at, waiting_since, solved_at, late_replies
      )
      select v_company, t.number, t.subject, t.status, v_customer, v_agent, v_start, c.id, t.priority,
        v_start, coalesce(v_reply, v_start), v_start,
        case when t.status in ('solved', 'closed') then v_reply + interval '3 hours' end, t.late
      from public.categories c where c.company_id = v_company and c.name = t.category
      returning id into v_ticket;

      insert into public.messages (company_id, ticket_id, author_id, author_name, from_staff, is_internal, body, created_at)
      select v_company, v_ticket, author, name, staff, internal, body, sent
      from (values
        (v_customer, t.customer_name, false, false, t.body,   v_start),
        (v_agent,    t.agent_name,    true,  true,  t.note,   v_reply - interval '2 minutes'),
        (v_agent,    t.agent_name,    true,  false, t.reply,  v_reply),
        (v_customer, t.customer_name, false, false, t.thanks, v_reply + interval '2 hours')
      ) as m (author, name, staff, internal, body, sent)
      where body is not null;

      if t.stars is not null then
        insert into public.ratings (ticket_id, company_id, customer_id, agent_id, stars, comment, created_at)
        values (v_ticket, v_company, v_customer, v_agent, t.stars, t.comment, v_reply + interval '4 hours');
      end if;
    end loop;
  end loop;
  perform set_config('request.jwt.claims', '', true);
end
$$;

commit;
