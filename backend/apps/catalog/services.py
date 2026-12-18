"""Catalog services: atomic inventory adjustment and CSV/Excel bulk import/export."""

from __future__ import annotations

import csv
import io
from typing import Any

import openpyxl
from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.accounts.services import record_audit_log
from apps.catalog.models import Category, Inventory, Product, StockMovement
from apps.merchants.models import MerchantStore

EXPORT_HEADERS = [
    "sku",
    "barcode",
    "category_ar",
    "category_en",
    "name_ar",
    "name_en",
    "description_ar",
    "base_price_iqd",
    "sale_price_iqd",
    "is_available",
]


@transaction.atomic
def adjust_inventory(
    *,
    inventory_id,
    delta: int,
    reason: str,
    actor,
    reference_id: str = "",
    note: str = "",
) -> tuple[Inventory, StockMovement]:
    """Atomically adjust stock quantity and append an immutable StockMovement record."""
    if delta == 0:
        raise ValidationError({"delta": "قيمة التعديل يجب ألا تساوي صفراً."})

    inventory = Inventory.objects.select_for_update().get(id=inventory_id)
    new_qty = inventory.quantity_on_hand + delta
    if new_qty < 0:
        raise ValidationError({"delta": "لا يمكن أن تصبح الكمية المتوفرة أقل من صفر."})

    inventory.quantity_on_hand = new_qty
    inventory.save(update_fields=["quantity_on_hand", "updated_at"])
    movement = StockMovement.objects.create(
        inventory=inventory,
        delta=delta,
        reason=reason,
        reference_id=reference_id,
        actor=actor,
        note=note,
    )
    return inventory, movement


def export_store_products(store: MerchantStore, export_format: str = "csv") -> tuple[bytes, str, str]:
    """Export store products to CSV (UTF-8 BOM) or XLSX."""
    products = Product.objects.filter(store=store).select_related("category").order_by("sort_order", "name_ar")
    rows = [
        [
            p.sku,
            p.barcode,
            p.category.name_ar,
            p.category.name_en,
            p.name_ar,
            p.name_en,
            p.description_ar,
            p.base_price_iqd,
            p.sale_price_iqd if p.sale_price_iqd is not None else "",
            "1" if p.is_available else "0",
        ]
        for p in products
    ]

    if export_format == "xlsx":
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Products"
        ws.append(EXPORT_HEADERS)
        for row in rows:
            ws.append(row)
        buf = io.BytesIO()
        wb.save(buf)
        return (
            buf.getvalue(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            f"jeebli-products-{store.id}.xlsx",
        )

    text_buf = io.StringIO()
    writer = csv.writer(text_buf)
    writer.writerow(EXPORT_HEADERS)
    writer.writerows(rows)
    return (
        text_buf.getvalue().encode("utf-8-sig"),
        "text/csv; charset=utf-8",
        f"jeebli-products-{store.id}.csv",
    )


def _parse_uploaded_rows(uploaded_file) -> list[dict[str, Any]]:
    filename = (getattr(uploaded_file, "name", "") or "").lower()
    raw_bytes = uploaded_file.read()

    if filename.endswith(".xlsx"):
        wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), read_only=True, data_only=True)
        ws = wb.active
        rows_iter = ws.iter_rows(values_only=True)
        headers = [str(h or "").strip() for h in next(rows_iter, ())]
        parsed = []
        for values in rows_iter:
            if not any(values):
                continue
            parsed.append({headers[idx]: values[idx] for idx in range(min(len(headers), len(values)))})
        return parsed

    decoded = raw_bytes.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(decoded))
    return [dict(row) for row in reader]


@transaction.atomic
def import_store_products(store: MerchantStore, uploaded_file, actor, request=None) -> dict[str, Any]:
    """Bulk-import store products from CSV or XLSX with per-row validation."""
    rows = _parse_uploaded_rows(uploaded_file)
    created_count = 0
    updated_count = 0
    errors: list[dict[str, Any]] = []

    for idx, row in enumerate(rows, start=2):
        name_ar = str(row.get("name_ar") or "").strip()
        category_ar = str(row.get("category_ar") or "").strip()
        if not name_ar or not category_ar:
            errors.append({"row": idx, "error": "الحقلان name_ar و category_ar مطلوبان."})
            continue

        try:
            base_price = int(row.get("base_price_iqd"))
            sale_raw = row.get("sale_price_iqd")
            sale_price = int(sale_raw) if sale_raw not in (None, "", "None") else None
            if base_price < 0 or (sale_price is not None and sale_price < 0):
                raise ValueError("negative price")
        except (TypeError, ValueError):
            errors.append({"row": idx, "error": "السعر يجب أن يكون عدداً صحيحاً غير سالب بـ IQD."})
            continue

        category, _ = Category.objects.get_or_create(
            store=store,
            name_ar=category_ar,
            defaults={"name_en": str(row.get("category_en") or "").strip()},
        )
        sku = str(row.get("sku") or "").strip()
        avail_raw = str(row.get("is_available") if row.get("is_available") is not None else "1").strip().lower()
        is_available = avail_raw not in ("0", "false", "no")

        defaults = {
            "category": category,
            "name_ar": name_ar,
            "name_en": str(row.get("name_en") or "").strip(),
            "description_ar": str(row.get("description_ar") or "").strip(),
            "barcode": str(row.get("barcode") or "").strip(),
            "base_price_iqd": base_price,
            "sale_price_iqd": sale_price,
            "is_available": is_available,
        }

        if sku:
            _, was_created = Product.objects.update_or_create(store=store, sku=sku, defaults=defaults)
        else:
            _, was_created = Product.objects.update_or_create(
                store=store, name_ar=name_ar, defaults={**defaults, "sku": ""}
            )
        if was_created:
            created_count += 1
        else:
            updated_count += 1

    summary = {"created": created_count, "updated": updated_count, "errors": errors}
    record_audit_log(
        actor=actor,
        action="CATALOG_BULK_IMPORT",
        entity_type="MerchantStore",
        entity_id=str(store.id),
        after=summary,
        request=request,
    )
    return summary
