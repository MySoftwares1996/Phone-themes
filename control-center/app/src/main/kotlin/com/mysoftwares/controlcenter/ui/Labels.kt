package com.mysoftwares.controlcenter.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.data.Category
import com.mysoftwares.controlcenter.data.Kind
import com.mysoftwares.controlcenter.data.Priority
import com.mysoftwares.controlcenter.data.ReminderCategory
import com.mysoftwares.controlcenter.data.Repeat
import com.mysoftwares.controlcenter.domain.View

@Composable
fun label(c: Category): String = stringResource(
    when (c) {
        Category.BANKING -> R.string.cat_banking
        Category.PAYMENTS -> R.string.cat_payments
        Category.OFFICE -> R.string.cat_office
        Category.PERSONAL -> R.string.cat_personal
        Category.SHOPPING -> R.string.cat_shopping
        Category.TRAVEL -> R.string.cat_travel
        Category.SOCIAL -> R.string.cat_social
        Category.OTHER -> R.string.cat_other
    },
)

/** Null when nothing particular was recognised. */
@Composable
fun label(k: Kind): String? = when (k) {
    Kind.NONE -> null
    Kind.OTP -> stringResource(R.string.kind_otp)
    Kind.DEBIT -> stringResource(R.string.kind_debit)
    Kind.CREDIT -> stringResource(R.string.kind_credit)
    Kind.PAYMENT -> stringResource(R.string.kind_payment)
    Kind.BILL -> stringResource(R.string.kind_bill)
    Kind.DELIVERY -> stringResource(R.string.kind_delivery)
    Kind.MISSED_CALL -> stringResource(R.string.kind_missed_call)
}

@Composable
fun label(v: View): String = stringResource(
    when (v) {
        View.ALL -> R.string.view_all
        View.UNREAD -> R.string.view_unread
        View.PINNED -> R.string.view_pinned
        View.IMPORTANT -> R.string.view_important
        View.ARCHIVED -> R.string.view_archived
    },
)

@Composable
fun label(r: Repeat): String = stringResource(
    when (r) {
        Repeat.NONE -> R.string.repeat_none
        Repeat.DAILY -> R.string.repeat_daily
        Repeat.WEEKLY -> R.string.repeat_weekly
        Repeat.MONTHLY -> R.string.repeat_monthly
    },
)

@Composable
fun label(p: Priority): String = stringResource(
    when (p) {
        Priority.LOW -> R.string.priority_low
        Priority.NORMAL -> R.string.priority_normal
        Priority.HIGH -> R.string.priority_high
    },
)

@Composable
fun label(c: ReminderCategory): String = stringResource(
    when (c) {
        ReminderCategory.PERSONAL -> R.string.cat_personal
        ReminderCategory.OFFICE -> R.string.cat_office
        ReminderCategory.BILLS -> R.string.cat_bills
        ReminderCategory.OTHER -> R.string.cat_other
    },
)
