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
                'address': 'Efoyta Tarmama Real Estate, 2nd floor, Atena Tera, Kolfe, Addis Ababa',
                'currency': 'ETB',
                'timezone': 'Africa/Addis_Ababa',
                'primary_color': '#B4854C',
                'secondary_color': '#8A5F2C',
                'accent_color': '#D97706',
                'login_tagline': 'Beauty, thoughtfully made.',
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
            ('Makeup', 'Bridal Makeup', 'Complete bridal look with lashes & prep.', Decimal('6500'), 120, 20, 20, 'bridal'),
            ('Makeup', 'Evening Glam Makeup', 'Polished event & party makeup with lashes.', Decimal('2800'), 75, 10, 15, 'makeup'),
            ('Makeup', 'Soft Natural Makeup', 'Fresh everyday beauty look.', Decimal('1800'), 45, 10, 10, 'makeup'),
            ('Hair', 'Braids (Knotless / Box)', 'Knotless and box braids, cornrows and twists.', Decimal('3200'), 180, 10, 15, 'braids'),
            ('Hair', 'Hair Color & Ombré', 'Highlights, streaks, and ombré.', Decimal('4500'), 150, 15, 15, 'color'),
            ('Hair', 'Sew-in', 'Curly, wavy or straight, sewn in by hand.', Decimal('3800'), 120, 10, 15, 'sewin'),
            ('Hair', 'Haircut & Styling', 'Pixies, bobs and layers, cut and styled.', Decimal('1500'), 60, 5, 10, 'cut'),
            ('Treatments', 'Hair Steam Treatment', 'Steam and nourishing care worked in by hand.', Decimal('1600'), 75, 5, 10, 'treatment'),
            ('Nails & Brows', 'Full Nail Set (Acrylic / Gel)', 'Extensions, gel polish and nail art.', Decimal('1900'), 90, 5, 15, 'nails'),
            ('Nails & Brows', 'Manicure & Pedicure', 'Hands and feet cleaned, shaped and polished.', Decimal('1200'), 60, 5, 10, 'nails'),
            ('Nails & Brows', 'Eyebrow Threading & Shaping', 'Precision threading and brow shaping.', Decimal('350'), 20, 5, 5, 'brows'),
        ]
        uandi_svcs = []
        for cname, sname, desc, price, dur, prep, clean, skill in svc_defs:
            s, _ = Service.objects.get_or_create(
                tenant=uandi, name=sname,
                defaults={
                    'category': cat_map[cname], 'description': desc, 'price': price,
                    'duration_minutes': dur, 'prep_minutes': prep, 'cleanup_minutes': clean, 'required_skill': skill,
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

        # Packages matching uimakeupstudio
        for pname, pprice, sessions, days, desc in [
            ('Bridal Radiance Package', Decimal('14000'), 2, 120, 'Consultation, trial, bridal makeup, lashes & hairstyling.'),
            ('Evening Glam Package', Decimal('4200'), 1, 60, 'Complexion prep, event makeup, lashes & hairstyling.'),
            ('VIP Full Salon Experience', Decimal('8500'), 1, 90, 'Makeup artistry, hairstyling, manicure & pedicure.'),
        ]:
            Package.objects.get_or_create(
                tenant=uandi, name=pname,
                defaults={'price': pprice, 'sessions_total': sessions, 'validity_days': days, 'description': desc},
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

        self.stdout.write(self.style.SUCCESS('Seeded BeautyOS plans, U and I Make Up Studio (Kolfe, ETB), Lumiere demo tenant, and accounts.'))
