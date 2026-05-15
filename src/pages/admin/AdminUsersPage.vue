<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { http } from '@/lib/http'
import type { Role, UserInfo } from '@/types/models'
import { useUiStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { useRouter } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'
import { useDebouncedRef } from '@/composables/useDebouncedRef'

const router = useRouter()
const ui = useUiStore()
const auth = useAuthStore()

function goBack() {
  router.back()
}

const loading = ref(false)
const saving = ref(false)
const q = ref('')
const debouncedQ = useDebouncedRef(q, 300)
const list = ref<UserInfo[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)

const roleOptions: Array<{ label: string; value: Role }> = [
  { label: '学员', value: 'Student' },
  { label: '讲师', value: 'Teacher' },
  { label: '管理员', value: 'Admin' },
]

function roleLabel(r: Role) {
  return roleOptions.find((x) => x.value === r)?.label ?? r
}

async function refresh(targetPage = page.value) {
  loading.value = true
  try {
    page.value = targetPage
    const params: Record<string, string | number> = {
      page: page.value,
      pageSize: pageSize.value,
    }
    const keyword = q.value.trim()
    if (keyword) params.q = keyword
    const res = await http.get('/admin/users', { params })
    const data = res.data as {
      code: number
      message: string
      data: { list: UserInfo[]; page: number; pageSize: number; total: number }
    }
    list.value = data.data.list
    total.value = data.data.total
    page.value = data.data.page
    pageSize.value = data.data.pageSize
  } catch (e: any) {
    ui.toast((e?.message as string | undefined) ?? '加载用户失败', 'error')
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  void refresh(1)
}

function handlePageChange(nextPage: number) {
  void refresh(nextPage)
}

function handlePageSizeChange(nextPageSize: number) {
  pageSize.value = nextPageSize
  void refresh(1)
}

const createDialog = reactive({
  open: false,
  username: '' as string,
  name: '' as string,
  roles: ['Student'] as Role[],
  password: '123456' as string,
})

function openCreate() {
  createDialog.open = true
  createDialog.username = ''
  createDialog.name = ''
  createDialog.roles = ['Student']
  createDialog.password = '123456'
}

async function submitCreate() {
  if (!createDialog.username.trim()) {
    ui.toast('请输入用户名', 'warning')
    return
  }
  if (!createDialog.name.trim()) {
    ui.toast('请输入姓名', 'warning')
    return
  }
  if (!createDialog.roles.length) {
    ui.toast('请至少选择一个角色', 'warning')
    return
  }
  saving.value = true
  try {
    await http.post('/admin/users', {
      username: createDialog.username.trim(),
      name: createDialog.name.trim(),
      roles: createDialog.roles,
      password: createDialog.password,
    })
    ui.toast('用户已创建', 'success')
    createDialog.open = false
    await refresh()
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '创建失败', 'error')
  } finally {
    saving.value = false
  }
}

const editDialog = reactive({
  open: false,
  userId: '' as string,
  username: '' as string,
  name: '' as string,
  roles: [] as Role[],
})

function openEdit(u: UserInfo) {
  editDialog.open = true
  editDialog.userId = u.id
  editDialog.username = u.username ?? (u.id.startsWith('u_') ? u.id.slice(2) : u.id)
  editDialog.name = u.name
  editDialog.roles = [...u.roles]
}

async function submitEdit() {
  if (!editDialog.name.trim()) {
    ui.toast('请输入姓名', 'warning')
    return
  }
  if (!editDialog.roles.length) {
    ui.toast('请至少选择一个角色', 'warning')
    return
  }
  saving.value = true
  try {
    await http.put(`/admin/users/${editDialog.userId}`, {
      name: editDialog.name.trim(),
      roles: editDialog.roles,
    })
    ui.toast('用户已更新', 'success')
    editDialog.open = false
    await refresh()
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '更新失败', 'error')
  } finally {
    saving.value = false
  }
}

const resetDialog = reactive({
  open: false,
  username: '' as string,
  newPassword: '' as string,
})

async function resetPassword(u: UserInfo) {
  saving.value = true
  try {
    const res = await http.post(`/admin/users/${u.id}/reset-password`)
    const data = res.data as { code: number; message: string; data: { newPassword: string } }
    resetDialog.open = true
    resetDialog.username = u.username ?? (u.id.startsWith('u_') ? u.id.slice(2) : u.id)
    resetDialog.newPassword = data.data.newPassword
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '重置失败', 'error')
  } finally {
    saving.value = false
  }
}

async function toggleDisabled(u: UserInfo) {
  saving.value = true
  try {
    if (u.disabled) {
      await http.post(`/admin/users/${u.id}/enable`)
      ui.toast('账号已启用', 'success')
    } else {
      await http.post(`/admin/users/${u.id}/disable`)
      ui.toast('账号已禁用', 'success')
    }
    await refresh()
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '操作失败', 'error')
  } finally {
    saving.value = false
  }
}

async function removeUser(u: UserInfo) {
  saving.value = true
  try {
    await http.delete(`/admin/users/${u.id}`)
    ui.toast('用户已删除', 'success')
    await refresh()
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '删除失败', 'error')
  } finally {
    saving.value = false
  }
}

const canOperate = computed(() => {
  return auth.roles.includes('Admin')
})

onMounted(() => {
  void refresh()
})

watch(
  () => debouncedQ.value,
  () => {
    void refresh(1)
  },
)
</script>

<template>
  <div class="space-y-4">
    <div class="app-card px-6 py-5">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <ElButton circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </ElButton>
          <div>
            <div class="text-lg font-semibold">用户管理</div>
            <div class="mt-1 text-sm text-[color:var(--muted)]">创建/编辑/禁用/重置密码/分配角色（Mock）。</div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <ElInput v-model="q" placeholder="搜索姓名/邮箱/用户名/ID" clearable class="w-[260px]" @keyup.enter="handleSearch" />
          <ElButton class="app-btn" :disabled="loading" @click="() => refresh()">刷新</ElButton>
          <ElButton class="app-btn" type="primary" :disabled="!canOperate" @click="openCreate">创建用户</ElButton>
        </div>
      </div>
    </div>

    <div v-if="loading" class="app-card h-[360px] animate-pulse" />
    <div v-else class="app-card px-4 py-4">
      <ElTable :data="list" stripe style="width: 100%">
        <ElTableColumn prop="name" label="姓名" min-width="160" />
        <ElTableColumn prop="id" label="用户ID" min-width="160" />
        <ElTableColumn label="状态" width="110">
          <template #default="scope">
            <ElTag v-if="scope.row.disabled" type="danger">已禁用</ElTag>
            <ElTag v-else type="success">启用</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="roles" label="角色" min-width="240">
          <template #default="scope">
            <div class="flex flex-wrap gap-1">
              <ElTag v-for="r in scope.row.roles" :key="r" type="info" effect="plain">
                {{ roleLabel(r) }}
              </ElTag>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="360" fixed="right">
          <template #default="scope">
            <div class="flex flex-wrap gap-2">
              <ElButton class="app-btn" size="small" :disabled="saving" @click="openEdit(scope.row)">编辑</ElButton>
              <ElButton
                class="app-btn"
                size="small"
                :disabled="saving"
                :type="scope.row.disabled ? 'success' : 'warning'"
                plain
                @click="toggleDisabled(scope.row)"
              >
                {{ scope.row.disabled ? '启用' : '禁用' }}
              </ElButton>
              <ElPopconfirm title="确认重置密码为 123456？" @confirm="resetPassword(scope.row)">
                <template #reference>
                  <ElButton class="app-btn" size="small" :disabled="saving" type="primary" plain>
                    重置密码
                  </ElButton>
                </template>
              </ElPopconfirm>
              <ElPopconfirm title="确认删除该用户？" @confirm="removeUser(scope.row)">
                <template #reference>
                  <ElButton class="app-btn" size="small" :disabled="saving" type="danger" plain>
                    删除
                  </ElButton>
                </template>
              </ElPopconfirm>
            </div>
          </template>
        </ElTableColumn>
      </ElTable>
      <ElEmpty v-if="!list.length" class="py-10" description="暂无用户" />
      <div v-if="total > 0" class="mt-4 flex justify-end">
        <ElPagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          @current-change="handlePageChange"
          @size-change="handlePageSizeChange"
        />
      </div>
    </div>

    <ElDialog v-model="createDialog.open" title="创建用户" width="560px">
      <ElForm label-position="top">
        <ElFormItem label="用户名（用于登录）">
          <ElInput v-model="createDialog.username" placeholder="例如：admin2（3-20 位字母/数字/下划线）" />
        </ElFormItem>
        <ElFormItem label="姓名">
          <ElInput v-model="createDialog.name" placeholder="例如：管理员二号" />
        </ElFormItem>
        <ElFormItem label="角色">
          <ElSelect v-model="createDialog.roles" multiple class="w-full" placeholder="请选择角色">
            <ElOption v-for="r in roleOptions" :key="r.value" :label="r.label" :value="r.value" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="初始密码">
          <ElInput v-model="createDialog.password" show-password />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <ElButton class="app-btn" @click="createDialog.open = false">取消</ElButton>
          <ElButton class="app-btn" type="primary" :loading="saving" @click="submitCreate">创建</ElButton>
        </div>
      </template>
    </ElDialog>

    <ElDialog v-model="editDialog.open" title="编辑用户" width="560px">
      <ElForm label-position="top">
        <ElFormItem label="用户名">
          <ElInput v-model="editDialog.username" disabled />
        </ElFormItem>
        <ElFormItem label="姓名">
          <ElInput v-model="editDialog.name" />
        </ElFormItem>
        <ElFormItem label="角色">
          <ElSelect v-model="editDialog.roles" multiple class="w-full" placeholder="请选择角色">
            <ElOption v-for="r in roleOptions" :key="r.value" :label="r.label" :value="r.value" />
          </ElSelect>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <ElButton class="app-btn" @click="editDialog.open = false">取消</ElButton>
          <ElButton class="app-btn" type="primary" :loading="saving" @click="submitEdit">保存</ElButton>
        </div>
      </template>
    </ElDialog>

    <ElDialog v-model="resetDialog.open" title="密码已重置" width="520px">
      <div class="space-y-2">
        <div class="text-sm">用户：<span class="font-semibold">{{ resetDialog.username }}</span></div>
        <div class="text-xs text-[color:var(--muted)]">新密码如下（请及时告知用户并建议尽快修改）。</div>
        <ElInput v-model="resetDialog.newPassword" readonly />
      </div>
      <template #footer>
        <div class="flex items-center justify-end">
          <ElButton class="app-btn" type="primary" @click="resetDialog.open = false">关闭</ElButton>
        </div>
      </template>
    </ElDialog>
  </div>
</template>
