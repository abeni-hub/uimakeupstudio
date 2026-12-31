from datetime import time, timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from core.models import (
    Appointment,
    Branch,
    Customer,
    Employee,
    Expense,
    InventoryItem,
    Notification,
    Order,
    OrderItem,
    Package,
    Payment,
    PaymentMethod,
    PaymentStatus,
    Plan,
    Role,
    SalaryType,
    Service,
    ServiceCategory,
    Supplier,
    SupportTicket,
    Tenant,
    TenantStatus,
    User,
    UserStatus,
    WebsiteMedia,
    WebsiteMediaSection,
    WebsiteMediaType,
)
from core.services import next_number


class Command(BaseCommand):
    help = 'Seed subscription plans, U and I Make Up Studio (Kolfe, Addis Ababa), Lumiere demo tenant, and accounts.'

    @transaction.atomic
    def handle(self, *args, **options):
        password = settings.DEMO_DEFAULT_PASSWORD

        # 1. Subscription Plans (prices in USD cents)
        plan_defs = [
            ('trial', 'Trial', 0, 1, 3, 512, 15, ['dashboard', 'appointments', 'orders', 'customers']),
            ('basic', 'Basic', 2900, 1, 8, 1024, 50, ['dashboard', 'appointments', 'orders', 'customers', 'services', 'inventory']),
            ('professional', 'Professional', 5900, 3, 25, 5120, 200, ['dashboard', 'appointments', 'orders', 'customers', 'services', 'inventory', 'finance', 'reports', 'packages']),
            ('enterprise', 'Enterprise', 12900, 10, 100, 20480, 1000, ['dashboard', 'appointments', 'orders', 'customers', 'services', 'inventory', 'finance', 'reports', 'packages', 'payroll', 'api']),
        ]
        plans = {}
        for code, name, price, mb, ms, stor, msvc, mods in plan_defs:
            plan, _ = Plan.objects.update_or_create(
                code=code,
                defaults={
                    'name': name,
                    'price_monthly': price,
                    'currency': 'USD',
                    'max_branches': mb,
                    'max_staff': ms,
                    'max_storage_mb': stor,
                    'max_services': msvc,
                    'enabled_modules': mods,
                },
            )
            plans[code] = plan

        # 2. Platform Owner
        if not User.objects.filter(email='superadmin@beautyos.app').exists():
            User.objects.create_superuser(
                email='superadmin@beautyos.app',
                password=password,
                full_name='BeautyOS Platform Owner',
            )

        # 3. Primary Tenant: U and I Make Up Studio (real Kolfe, Addis Ababa details)
        uandi, _ = Tenant.objects.update_or_create(
            slug='uandimakeup',
            defaults={
                'name': 'U and I Make Up Studio',
                'status': TenantStatus.ACTIVE,
                'plan': plans['professional'],
                'owner_email': 'owner@uandimakeup.com',
                'phone': '+251 91 267 7497',
                'secondary_phone': '+251 92 680 1627',
                'address': 'Efoyta Tarmama Real Estate, 2nd floor, Atena Tera, Kolfe, Addis Ababa',
                'currency': 'ETB',
                'timezone': 'Africa/Addis_Ababa',
                'primary_color': '#B4854C',
                'secondary_color': '#8A5F2C',
                'accent_color': '#D97706',
                'login_tagline': 'Beauty, thoughtfully made.',
                'telegram_url': 'https://t.me/UandImakeupstudio',
                'instagram_url': 'https://www.instagram.com/uandimakeupandombre/',
                'tiktok_url': 'https://www.tiktok.com/@uandimakeupandombra',
                'hours_text': 'Monday–Sunday: 9:00 AM–8:00 PM',
                'hours_text_am': 'ከሰኞ እስከ እሑድ፡ ከጠዋቱ 3:00 እስከ ማታ 2:00 ሰዓት',
                'hero_title': 'Unveil Your Timeless Elegance',
                'hero_title_am': 'ጊዜ የማይሽረውን ውበትዎን ይግለጡ',
                'hero_copy': 'Makeup, hair, braids, and nails in Addis Ababa — created around the woman you already are.',
                'hero_copy_am': 'ሜካፕ፣ ፀጉር፣ ሽሩባ እና ጥፍር በአዲስ አበባ — ለእርስዎ የተዘጋጀ።',
                'work_title': 'See it before you book it',
                'work_title_am': 'ከመያዝዎ በፊት ስራችንን ይመልከቱ',
                'work_copy': 'Our own clients and our own work. Pick the look you like and book it.',
                'work_copy_am': 'የራሳችን ደንበኞች፣ የራሳችን ስራ። የወደዱትን ይምረጡ እና ይያዙ።',
                'gallery_title': 'Find your look',
                'gallery_title_am': 'የሚወዱትን ያግኙ',
                'gallery_copy': 'Our work, sorted by service. Open a photo to see it up close.',
                'gallery_copy_am': 'ስራችን በአገልግሎት ተለይቶ። በቅርበት ለማየት ፎቶ ይክፈቱ።',
                'studio_title': 'The people behind your look',
                'studio_title_am': 'ከውበትዎ ጀርባ ያሉ ሰዎች',
                'studio_copy': 'Filmed in our own salon in Kolfe, while we work.',
                'studio_copy_am': 'በኮልፌ በሚገኘው ሳሎናችን፣ በስራ ላይ ሳለን የተቀረጸ።',
                'subscription_ends_at': timezone.localdate() + timedelta(days=30),
            },
        )
        uandi_main, _ = Branch.objects.get_or_create(
            tenant=uandi, name='Kolfe Main Studio',
            defaults={
                'address': 'Efoyta Tarmama Real Estate, 2nd floor, Atena Tera, Kolfe, Addis Ababa',
                'phone': '+251 91 267 7497',
                'is_main': True,
            },
        )

        # Categories & Services matching uimakeupstudio
        cat_map = {}
        for idx, cname in enumerate(['Makeup', 'Hair', 'Nails & Brows', 'Treatments'], start=1):
            cat, _ = ServiceCategory.objects.get_or_create(tenant=uandi, name=cname, defaults={'sort_order': idx})
            cat_map[cname] = cat

        svc_defs = [
            ('Makeup', 'Bridal Makeup', 'የሙሽራ ሜካፕ', 'Complete bridal look with lashes & prep.', 'ለሙሽራ የተሟላ ሜካፕ፣ ላሽ እና የቆዳ ዝግጅት።', Decimal('6500'), 120, 20, 20, 'bridal', 1),
            ('Makeup', 'Evening Glam Makeup', 'የምሽት ግላም ሜካፕ', 'Polished event & party makeup with lashes.', 'ለድግስ እና ለልዩ ዝግጅት የተጠራ ሜካፕ።', Decimal('2800'), 75, 10, 15, 'makeup', 2),
            ('Makeup', 'Soft Natural Makeup', 'ተፈጥሯዊ ሜካፕ', 'Fresh everyday beauty look.', 'ለዕለት ተዕለት የሚሆን ለስላሳ ተፈጥሯዊ ሜካፕ።', Decimal('1800'), 45, 10, 10, 'makeup', 3),
            ('Hair', 'Braids (Knotless / Box)', 'ሽሩባ (ኖትለስ / ቦክስ)', 'Knotless and box braids, cornrows and twists.', 'ኖትለስ እና ቦክስ ብሬድ፣ ሽሩባ እና ትዊስት።', Decimal('3200'), 180, 10, 15, 'braids', 4),
            ('Hair', 'Hair Color & Ombré', 'የፀጉር ቀለም እና ኦምብሬ', 'Highlights, streaks, and ombré.', 'ሃይላይት፣ ስትሪክስ እና ኦምብሬ።', Decimal('4500'), 150, 15, 15, 'color', 5),
            ('Hair', 'Sew-in', 'ሶው-ኢን', 'Curly, wavy or straight, sewn in by hand.', 'ከርሊ፣ ዌቭ ወይም ቀጥ ያለ፣ በእጅ የሚሰፋ።', Decimal('3800'), 120, 10, 15, 'sewin', 6),
            ('Hair', 'Haircut & Styling', 'የፀጉር ቁረጥ እና ስታይል', 'Pixies, bobs and layers, cut and styled.', 'ፒክሲ፣ ቦብ እና ሌየር፣ ተቆርጦ ስታይል የሚደረግ።', Decimal('1500'), 60, 5, 10, 'cut', 7),
            ('Treatments', 'Hair Steam Treatment', 'የፀጉር ስቲም ትሪትመንት', 'Steam and nourishing care worked in by hand.', 'በእንፋሎት እና በእጅ የሚሰጥ የፀጉር እንክብካቤ።', Decimal('1600'), 75, 5, 10, 'treatment', 8),
            ('Nails & Brows', 'Full Nail Set (Acrylic / Gel)', 'ሙሉ የጥፍር ስራ (አክሪሊክ / ጄል)', 'Extensions, gel polish and nail art.', 'ሙሉ ኤክስቴንሽን፣ አክሪሊክ፣ ጄል እና የጥፍር ጥበብ።', Decimal('1900'), 90, 5, 15, 'nails', 9),
            ('Nails & Brows', 'Manicure & Pedicure', 'ሜኒኪዩር እና ፔዲኪዩር', 'Hands and feet cleaned, shaped and polished.', 'የእጅ እና የእግር ጥፍር ጽዳት፣ ቅርጽ እና ቀለም።', Decimal('1200'), 60, 5, 10, 'nails', 10),
            ('Nails & Brows', 'Eyebrow Threading & Shaping', 'የቅንድብ ቅርጽ ማውጣት', 'Precision threading and brow shaping.', 'በክር ማስተካከል እና ቅርጽ ማውጣት።', Decimal('350'), 20, 5, 5, 'brows', 11),
        ]
        uandi_svcs = []
        for cname, sname, sname_am, desc, desc_am, price, dur, prep, clean, skill, order in svc_defs:
            s, _ = Service.objects.update_or_create(
                tenant=uandi, name=sname,
                defaults={
                    'category': cat_map[cname], 'name_am': sname_am, 'description': desc, 'description_am': desc_am,
                    'price': price, 'duration_minutes': dur, 'prep_minutes': prep, 'cleanup_minutes': clean,
                    'required_skill': skill, 'sort_order': order, 'show_on_website': True,
                },
            )
            uandi_svcs.append(s)

        # Staff accounts for U and I
        uandi_staff_defs = [
            ('owner@uandimakeup.com', 'Selamawit Bekele', Role.SALON_OWNER, 'Studio Owner', SalaryType.MONTHLY, Decimal('25000'), Decimal('0')),
            ('manager@uandimakeup.com', 'Hanna Tadesse', Role.GENERAL_MANAGER, 'General Manager', SalaryType.MONTHLY, Decimal('18000'), Decimal('5')),
            ('receptionist@uandimakeup.com', 'Bethelhem Alemu', Role.RECEPTIONIST, 'Front Desk', SalaryType.MONTHLY, Decimal('9500'), Decimal('0')),
            ('artist@uandimakeup.com', 'Tigist Mekonnen', Role.MAKEUP_ARTIST, 'Lead Makeup Artist', SalaryType.MONTHLY, Decimal('14000'), Decimal('12')),
            ('accountant@uandimakeup.com', 'Dawit Girma', Role.ACCOUNTANT, 'Accountant', SalaryType.MONTHLY, Decimal('13000'), Decimal('0')),
        ]
        uandi_emps = []
        for email, full_name, role, pos, stype, samount, cpct in uandi_staff_defs:
            user, created = User.objects.get_or_create(
                email=email,
                defaults={
                    'full_name': full_name, 'tenant': uandi, 'role': role, 'status': UserStatus.ACTIVE,
                    'phone': '+251 92 680 1627' if role == Role.SALON_OWNER else None,
                },
            )
            if created:
                user.set_password(password)
                user.save(update_fields=['password'])
            emp, _ = Employee.objects.get_or_create(
                user=user,
                defaults={
                    'tenant': uandi, 'position': pos, 'branch': uandi_main,
                    'salary_type': stype, 'salary_amount': samount, 'commission_pct': cpct,
                    'hire_date': timezone.localdate() - timedelta(days=180),
                },
            )
            uandi_emps.append(emp)

        # Ethiopian Customers
        cust_defs = [
            ('Meron Kebede', '+251911200001', 'Soft matte preference', 180),
            ('Rahel Tesfaye', '+251911200002', 'Bridal trial booked for next month', 320),
            ('Blen Desta', '+251911200003', 'Regular nails & brows client', 140),
            ('Eyerusalem Yohannes', '+251911200004', 'Caramel highlights repeat client', 220),
            ('Saron Haile', '+251911200005', 'Prefers morning appointments', 95),
        ]
        uandi_custs = []
        for name, phone, notes, pts in cust_defs:
            c, _ = Customer.objects.get_or_create(
                tenant=uandi, phone=phone,
                defaults={'full_name': name, 'gender': 'female', 'notes': notes, 'loyalty_points': pts, 'photo_consent': True},
            )
            uandi_custs.append(c)

        # Suppliers & Inventory
        sup, _ = Supplier.objects.get_or_create(
            tenant=uandi, name='Addis Beauty Supply',
            defaults={'phone': '+251911300400', 'address': 'Merkato, Addis Ababa'},
        )
        inv_defs = [
            ('Foundation - Warm Honey', 'UI-FDN-01', 'Makeup', 'pcs', Decimal('1200'), Decimal('2400'), Decimal('18'), Decimal('5')),
            ('Setting Spray', 'UI-SPR-02', 'Makeup', 'pcs', Decimal('850'), Decimal('1700'), Decimal('4'), Decimal('6')),
            ('Gel Polish - Burgundy Gold', 'UI-NL-03', 'Nails', 'pcs', Decimal('450'), Decimal('950'), Decimal('22'), Decimal('8')),
            ('Deep Conditioning Mask', 'UI-HR-04', 'Hair', 'pcs', Decimal('900'), Decimal('1800'), Decimal('11'), Decimal('5')),
        ]
        for name, sku, cat, unit, pprice, sprice, qty, min_qty in inv_defs:
            InventoryItem.objects.get_or_create(
                tenant=uandi, sku=sku,
                defaults={
                    'branch': uandi_main, 'name': name, 'category': cat, 'unit': unit,
                    'purchase_price': pprice, 'selling_price': sprice, 'stock_quantity': qty, 'min_stock_level': min_qty,
                },
            )

        # Packages matching uimakeupstudio (full bilingual CMS data, editable anytime from Admin!)
        pkg_defs = [
            {
                'name': 'Bridal Radiance Package',
                'name_am': 'ልዩ የሙሽራ ብርሃን ፓኬጅ',
                'price': Decimal('14000'),
                'sessions_total': 2,
                'validity_days': 120,
                'sort_order': 1,
                'description': 'A calm, complete beauty ritual for your most meaningful day.',
                'description_am': 'ለአስፈላጊው ቀንዎ የተሟላ እና ጸጥ ያለ የውበት ልምድ።',
                'best_for': 'Best for brides and wedding celebrations.',
                'best_for_am': 'ለሙሽራዎች እና ለሰርግ ዝግጅቶች።',
                'items': [
                    'Personalized bridal consultation',
                    'Skin preparation',
                    'Bridal makeup',
                    'Lash application',
                    'Bridal hairstyling',
                    'Touch-up guidance or kit, where available',
                ],
                'items_am': ['የግል የሙሽራ ምክክር', 'የቆዳ ዝግጅት', 'የሙሽራ ሜካፕ', 'የላሽ አተገባበር', 'የሙሽራ የፀጉር ስታይል', 'የመንካት መመሪያ ወይም ኪት ካለ'],
                'photo_urls': ['/images/hero/Elegant Side-Eye in Traditional Embroidery.webp'],
            },
            {
                'name': 'Evening Glam Package',
                'name_am': 'የምሽት ግላም ፓኬጅ',
                'price': Decimal('4200'),
                'sessions_total': 1,
                'validity_days': 60,
                'sort_order': 2,
                'description': 'Polished beauty for the celebration that deserves a little extra.',
                'description_am': 'ለልዩ ዝግጅትዎ የተጠራ ውበት።',
                'best_for': 'Best for parties, celebrations, and special occasions.',
                'best_for_am': 'ለድግሶች፣ በዓላት እና ልዩ አጋጣሚዎች።',
                'items': ['Complexion preparation', 'Evening or event makeup', 'Eye makeup and lashes', 'Hairstyling', 'Finishing touches'],
                'items_am': ['የፊት ቆዳ ዝግጅት', 'የምሽት ወይም የዝግጅት ሜካፕ', 'የዓይን ሜካፕ እና ላሽ', 'የፀጉር ስታይል', 'የመጨረሻ ንክኪዎች'],
                'photo_urls': ['/images/makeup/Elegant Mauve Glamour Portrait.webp'],
            },
            {
                'name': 'VIP Full Salon Experience',
                'name_am': 'ልዩ ሙሉ ሳሎን ልምድ',
                'price': Decimal('8500'),
                'sessions_total': 1,
                'validity_days': 90,
                'sort_order': 3,
                'description': 'A coordinated head-to-toe experience, thoughtfully paced for you.',
                'description_am': 'ለእርስዎ የተዘጋጀ የሙሉ ሰውነት የውበት ልምድ።',
                'best_for': 'Best for customers seeking a coordinated beauty experience.',
                'best_for_am': 'የተቀናጀ የውበት ልምድ ለሚፈልጉ።',
                'items': ['Makeup artistry', 'Hairstyling', 'Manicure', 'Pedicure', 'Personalized beauty preparation'],
                'items_am': ['የሜካፕ ጥበብ', 'የፀጉር ስታይል', 'ሜኒኪዩር', 'ፔዲኪዩር', 'የግል የውበት ዝግጅት'],
                'photo_urls': [
                    '/images/makeup/Elegant Hollywood Waves Beauty Portrait.webp',
                    '/images/color/Glossy Caramel Waves in a Modern Salon.webp',
                    '/images/nails/Split-Panel Gold French Tip Manicure (Edited).webp',
                    '/images/pedi/Upscale Salon Pedicure Session.webp',
                    '/images/makeup/Salon Portrait With Hair Stylist.webp',
                ],
            },
        ]
        for pdata in pkg_defs:
            Package.objects.update_or_create(
                tenant=uandi,
                name=pdata['name'],
                defaults={**pdata, 'show_on_website': True, 'is_active': True},
            )

        # Demo orders, payments, appointments, expenses (only if empty)
        if not Order.objects.filter(tenant=uandi).exists():
            today = timezone.localdate()
            methods = [PaymentMethod.CASH, PaymentMethod.MOBILE_MONEY, PaymentMethod.BANK_TRANSFER, PaymentMethod.CARD]
            for i in range(6):
                svc = uandi_svcs[i % len(uandi_svcs)]
                cust = uandi_custs[i % len(uandi_custs)]
                order = Order.objects.create(
                    tenant=uandi, branch=uandi_main, customer=cust,
                    order_number=next_number(uandi, 'order'),
                    order_type='bridal' if i == 0 else 'walk_in',
                    status='completed',
                    payment_status=PaymentStatus.PAID if i < 5 else PaymentStatus.PARTIALLY_PAID,
                    subtotal=svc.price, total=svc.price,
                )
                OrderItem.objects.create(
                    tenant=uandi, order=order, item_kind='service', service=svc,
                    name=svc.name, quantity=1, unit_price=svc.price, total_line=svc.price,
                    employee=uandi_emps[3], commission_rate=uandi_emps[3].commission_pct,
                )
                pay_amt = svc.price if i < 5 else (svc.price * Decimal('0.5')).quantize(Decimal('0.01'))
                Payment.objects.create(tenant=uandi, order=order, amount=pay_amt, method=methods[i % 4])

            Expense.objects.create(tenant=uandi, branch=uandi_main, category='rent', description='Kolfe studio rent (monthly)', amount=Decimal('45000'), expense_date=today - timedelta(days=2), paid_to='Efoyta Real Estate')
            Expense.objects.create(tenant=uandi, branch=uandi_main, category='supplies', description='Lashes, cotton & disposables', amount=Decimal('4200'), expense_date=today - timedelta(days=1), paid_to=sup.name)

            Appointment.objects.create(
                tenant=uandi, branch=uandi_main, customer=uandi_custs[0], employee=uandi_emps[3], service=uandi_svcs[1],
                appointment_number=next_number(uandi, 'appointment'),
                scheduled_date=today, start_time=time(11, 0), end_time=time(12, 40),
                status='confirmed', source='reception',
            )
            Appointment.objects.create(
                tenant=uandi, branch=uandi_main, customer=uandi_custs[1], employee=uandi_emps[3], service=uandi_svcs[0],
                appointment_number=next_number(uandi, 'appointment'),
                scheduled_date=today + timedelta(days=1), start_time=time(9, 30), end_time=time(12, 10),
                status='scheduled', source='online',
            )
            Notification.objects.create(
                tenant=uandi, title='Welcome to BeautyOS',
                body='U and I Make Up Studio workspace is ready on Django REST Framework + PostgreSQL.',
                kind='info', link_page='dashboard',
            )
            SupportTicket.objects.create(
                tenant=uandi, subject='Exact Google Maps pin update',
                message='Please confirm our Atena Tera Kolfe coordinates for the public site.',
                priority='normal', created_by=uandi_emps[0].user,
            )

        # 4. Second Tenant (proves strict multi-tenant isolation!)
        lumiere, _ = Tenant.objects.update_or_create(
            slug='lumieresalon',
            defaults={
                'name': 'Lumière Hair & Nails',
                'status': TenantStatus.TRIAL,
                'plan': plans['basic'],
                'owner_email': 'owner@lumieresalon.com',
                'phone': '+251 91 555 0199',
                'address': 'Bole Medhanialem, Addis Ababa',
                'currency': 'ETB',
                'timezone': 'Africa/Addis_Ababa',
                'primary_color': '#0F766E',
                'secondary_color': '#115E59',
                'accent_color': '#D97706',
                'login_tagline': 'Beauty, refined',
                'trial_ends_at': timezone.now() + timedelta(days=14),
            },
        )
        lum_main, _ = Branch.objects.get_or_create(tenant=lumiere, name='Bole Main', defaults={'is_main': True})
        lum_user, created = User.objects.get_or_create(
            email='owner@lumieresalon.com',
            defaults={'full_name': 'Lidya Mengistu', 'tenant': lumiere, 'role': Role.SALON_OWNER, 'status': UserStatus.ACTIVE},
        )
        if created:
            lum_user.set_password(password)
            lum_user.save(update_fields=['password'])
        Employee.objects.get_or_create(user=lum_user, defaults={'tenant': lumiere, 'position': 'Owner', 'branch': lum_main})
        Service.objects.get_or_create(tenant=lumiere, name='Signature Blowout', defaults={'price': Decimal('1400'), 'duration_minutes': 50})
        Customer.objects.get_or_create(tenant=lumiere, phone='+251911888001', defaults={'full_name': 'Mahlet Solomon'})

        # 5. Seed existing uimakeupstudio Website Media (uses get_or_create so owner edits are preserved!)
        work_defs = [
            ('Hair color', 'የፀጉር ቀለም', 'Hair color', '/videos/work/color.mp4', '/videos/work/color.webp', False, False),
            ('Haircut', 'የፀጉር ቁረጥ', 'Haircut', '/videos/work/cut.mp4', '/videos/work/cut.webp', False, False),
            ('Inside our salon', 'በሳሎናችን ውስጥ', '', '/videos/work/service.mp4', '/videos/work/service.webp', False, True),
            ('Sew-in', 'ሶው-ኢን', 'Sew-in', '/videos/work/sawin.mp4', '/videos/work/sawin.webp', False, False),
            ('Makeup', 'ሜካፕ', 'Makeup', '/videos/work/makeup.mp4', '/videos/work/makeup.webp', True, False),
            ('Ponytail', 'ፖኒቴል', 'Ponytail', '/videos/work/pony.mp4', '/videos/work/pony.webp', False, False),
            ('Hair color', 'የፀጉር ቀለም', 'Hair color', '/videos/work/color1.mp4', '/videos/work/color1.webp', False, False),
            ('Sew-in', 'ሶው-ኢን', 'Sew-in', '/videos/work/sawin2.mp4', '/videos/work/sawin2.webp', False, False),
            ('Makeup', 'ሜካፕ', 'Makeup', '/videos/work/makeup2.mp4', '/videos/work/makeup2.webp', False, False),
            ('Hair color', 'የፀጉር ቀለም', 'Hair color', '/videos/work/color2.mp4', '/videos/work/color2.webp', False, False),
            ('Hair color', 'የፀጉር ቀለም', 'Hair color', '/videos/work/color3.mp4', '/videos/work/color3.webp', False, False),
        ]
        for idx, (title, title_am, svc_name, m_url, p_url, is_lead, is_tour) in enumerate(work_defs, start=1):
            WebsiteMedia.objects.get_or_create(
                tenant=uandi,
                section=WebsiteMediaSection.WORK,
                media_url=m_url,
                defaults={
                    'title': title,
                    'title_am': title_am,
                    'service_name': svc_name,
                    'media_type': WebsiteMediaType.VIDEO,
                    'poster_url': p_url,
                    'is_lead': is_lead,
                    'is_tour': is_tour,
                    'sort_order': idx,
                    'is_active': True,
                },
            )

        gallery_groups = [
            ('makeup', 'Makeup', 'ሜካፕ', [
                ('Elegant Hollywood Waves Beauty Portrait', '/images/makeup/Elegant%20Hollywood%20Waves%20Beauty%20Portrait.webp'),
                ('Elegant Mauve Glamour Portrait', '/images/makeup/Elegant%20Mauve%20Glamour%20Portrait.webp'),
                ('Glamorous Hair Salon Portrait', '/images/makeup/Glamorous%20Hair%20Salon%20Portrait.webp'),
                ('Salon Portrait With Hair Stylist', '/images/makeup/Salon%20Portrait%20With%20Hair%20Stylist.webp'),
            ]),
            ('braids', 'Braids', 'ሽሩባ', [
                ('Caramel Twists with Curled Ends', '/images/braid/Caramel%20Twists%20with%20Curled%20Ends.webp'),
                ('Focused Cornrow Braiding Session', '/images/braid/Focused%20Cornrow%20Braiding%20Session%20(1).webp'),
                ('Honey-Blonde Braids in a Modern Salon', '/images/braid/Honey-Blonde%20Braids%20in%20a%20Modern%20Salon.webp'),
                ('Knotless Braids in the Modern Salon', '/images/braid/Knotless%20Braids%20in%20the%20Modern%20Salon.webp'),
                ('Modern Salon Box Braids Showcase', '/images/braid/Modern%20Salon%20Box%20Braids%20Showcase.webp'),
            ]),
            ('color', 'Hair color', 'የፀጉር ቀለም', [
                ('Burgundy Curls in a Modern Salon', '/images/color/Burgundy%20Curls%20in%20a%20Modern%20Salon.webp'),
                ('Glossy Caramel Waves in a Modern Salon', '/images/color/Glossy%20Caramel%20Waves%20in%20a%20Modern%20Salon.webp'),
                ('Salon Curls and Focused Stylist', '/images/color/Salon%20Curls%20and%20Focused%20Stylist.webp'),
                ('Salon Styling Session', '/images/color/Salon%20Styling%20Session.webp'),
            ]),
            ('sew-in', 'Sew-in', 'ሶው-ኢን', [
                ('Braided Curls in a Modern Salon', '/images/sewin/Braided%20Curls%20in%20a%20Modern%20Salon.webp'),
                ('Glamorous Beauty Salon Wig Display', '/images/sewin/Glamorous%20Beauty%20Salon%20Wig%20Display.webp'),
                ('Honey-Blonde Curls at the Salon', '/images/sewin/Honey-Blonde%20Curls%20at%20the%20Salon.webp'),
                ('Salon Curls and Golden Glow', '/images/sewin/Salon%20Curls%20and%20Golden%20Glow.webp'),
            ]),
            ('nails', 'Nails', 'ጥፍር', [
                ('Glamorous Pink and White French Manicure', '/images/nails/Glamorous%20Pink%20and%20White%20French%20Manicure.webp'),
                ('Glossy Burgundy and Gold Manicure', '/images/nails/Glossy%20Burgundy%20and%20Gold%20Manicure.webp'),
                ('Polka Dot Glam Nail Art', '/images/nails/Polka%20Dot%20Glam%20Nail%20Art.webp'),
                ('Split-Panel Gold French Tip Manicure', '/images/nails/Split-Panel%20Gold%20French%20Tip%20Manicure%20(Edited).webp'),
            ]),
            ('haircut', 'Haircut', 'የፀጉር ቁረጥ', [
                ('Glossy Layered Bob in the Salon', '/images/cut/Glossy%20Layered%20Bob%20in%20the%20Salon.webp'),
                ('Glossy Tapered Pixie Salon Cut', '/images/cut/Glossy%20Tapered%20Pixie%20Salon%20Cut.webp'),
                ('Modern Portrait with Sculpted Waves', '/images/cut/Modern%20Portrait%20with%20Sculpted%20Waves.webp'),
                ('Smiling Side-Swept Pixie Portrait', '/images/cut/Smiling%20Side-Swept%20Pixie%20Portrait.webp'),
            ]),
            ('treatment', 'Hair treatment', 'የፀጉር ትሪትመንት', [
                ('Modern Salon Hair Treatment', '/images/treatment/Modern%20Salon%20Hair%20Treatment.webp'),
                ('Salon Hair Treatment Portrait', '/images/treatment/Salon%20Hair%20Treatment%20Portrait.webp'),
                ('Salon Styling Session', '/images/treatment/Salon%20Styling%20Session%20(1).webp'),
                ('Upscale Salon Hair Treatment', '/images/treatment/Upscale%20Salon%20Hair%20Treatment.webp'),
            ]),
            ('mani-pedi', 'Manicure & pedicure', 'ሜኒኪዩር እና ፔዲኪዩር', [
                ('Focused Salon Manicure Session', '/images/pedi/Focused%20Salon%20Manicure%20Session.webp'),
                ('Upscale Salon Pedicure Session', '/images/pedi/Upscale%20Salon%20Pedicure%20Session.webp'),
            ]),
        ]
        # Interleave across groups so neighbouring cards on the ring stay varied
        g_max = max(len(items) for _, _, _, items in gallery_groups)
        g_order = 1
        for i in range(g_max):
            for cat, cat_en, cat_am, items in gallery_groups:
                if i < len(items):
                    alt, url = items[i]
                    WebsiteMedia.objects.get_or_create(
                        tenant=uandi,
                        section=WebsiteMediaSection.GALLERY,
                        media_url=url,
                        defaults={
                            'title': alt,
                            'title_am': cat_am,
                            'category': cat,
                            'category_label': cat_en,
                            'category_label_am': cat_am,
                            'service_name': cat_en,
                            'media_type': WebsiteMediaType.IMAGE,
                            'sort_order': g_order,
                            'is_active': True,
                        },
                    )
                    g_order += 1

        before_after_defs = [
            ('Color and treatment', 'የፀጉር ቀለም እና ትሪትመንት', 'Hair color, Hair treatment', '/images/beforeafter/before.webp', '/images/beforeafter/after.webp', {'eyeLine': 0.37, 'before_eyes': [0.483, 0.45], 'before_zoom': 1.65, 'after_eyes': [0.558, 0.33], 'after_zoom': 1.14}),
            ('Brows and makeup', 'ቅንድብ እና ሜካፕ', 'Eyebrows, Makeup', '/images/beforeafter/before2.webp', '/images/beforeafter/after2.webp', {'eyeLine': 0.4, 'before_eyes': [0.5, 0.466], 'before_zoom': 1.3, 'after_eyes': [0.454, 0.38], 'after_zoom': 1.11}),
            ('Haircut and color', 'የፀጉር ቁረጥ እና ቀለም', 'Haircut, Hair color', '/images/beforeafter/before3.webp', '/images/beforeafter/after3.webp', {'eyeLine': 0.53, 'before_eyes': [0.394, 0.634], 'before_zoom': 1.3, 'after_eyes': [0.52, 0.47], 'after_zoom': 1.15}),
            ('Full makeup', 'ሙሉ ሜካፕ', 'Makeup', '/images/beforeafter/before1.webp', '/images/beforeafter/after1.webp', {'eyeLine': 0.45, 'before_eyes': [0.59, 0.473], 'before_zoom': 1.23, 'after_eyes': [0.5375, 0.469], 'after_zoom': 1.1}),
        ]
        for idx, (title, title_am, svc_name, b_url, a_url, meta) in enumerate(before_after_defs, start=1):
            WebsiteMedia.objects.get_or_create(
                tenant=uandi,
                section=WebsiteMediaSection.BEFORE_AFTER,
                media_url=b_url,
                defaults={
                    'title': title,
                    'title_am': title_am,
                    'service_name': svc_name,
                    'media_type': WebsiteMediaType.IMAGE,
                    'secondary_url': a_url,
                    'meta': meta,
                    'sort_order': idx,
                    'is_active': True,
                },
            )

        studio_defs = [
            ('hair', 'Hair', 'ፀጉር', 'Sew-ins, braids and curls, done by hand.', 'ሽሩባ፣ ከርል እና ሶው-ኢን፣ በእጅ የሚሰራ።', '/videos/studio/hair.mp4', '/videos/studio/hair-small.mp4', '/videos/studio/hair.webp'),
            ('nails', 'Nails', 'ጥፍር', 'At the table under the lit arches, with every color on the wall.', 'በሚያበሩት መደርደሪያዎች ስር፣ ሁሉም ቀለሞች በግድግዳው ላይ።', '/videos/studio/nails.mp4', '/videos/studio/nails-small.mp4', '/videos/studio/nails.webp'),
            ('color', 'Color and styling', 'ቀለም እና ስታይል', 'Finished by hand, curl by curl.', 'በእጅ፣ ከርል በከርል የሚጠናቀቅ።', '/videos/studio/color.mp4', '/videos/studio/color-small.mp4', '/videos/studio/color.webp'),
            ('room', 'Our salon', 'ሳሎናችን', 'Where it all happens.', 'ሁሉም ነገር የሚሰራበት ቦታ።', '/videos/studio/room.mp4', '/videos/studio/room-small.mp4', '/videos/studio/room.webp'),
        ]
        for idx, (cat, title, title_am, sub, sub_am, v_url, v_small, p_url) in enumerate(studio_defs, start=1):
            WebsiteMedia.objects.get_or_create(
                tenant=uandi,
                section=WebsiteMediaSection.STUDIO,
                media_url=v_url,
                defaults={
                    'category': cat,
                    'title': title,
                    'title_am': title_am,
                    'subtitle': sub,
                    'subtitle_am': sub_am,
                    'media_type': WebsiteMediaType.VIDEO,
                    'secondary_url': v_small,
                    'poster_url': p_url,
                    'sort_order': idx,
                    'is_active': True,
                },
            )

        self.stdout.write(self.style.SUCCESS('Seeded BeautyOS plans, U and I Make Up Studio (Kolfe, ETB), website media, Lumiere demo tenant, and accounts.'))
