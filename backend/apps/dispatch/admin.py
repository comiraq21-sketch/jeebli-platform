from django.contrib import admin

from apps.dispatch.models import DeliveryProof, DeliveryTask, LocationUpdate, OrderAssignment

admin.site.register([OrderAssignment, DeliveryTask, DeliveryProof, LocationUpdate])
