; ============================================================
; QDeploy 内置 Inno Setup 模板
;
; 打包阶段 QDeploy 在工作目录里写两个文件，然后调 ISCC：
;   <应用名>.iss       QDeploy 生成：6 个 #define + 一行 #include
;   common_setup.iss   本文件（QDeploy 从 exe 里写出来）
;
; 本文件只认下面 6 个 define，值全部由 QDeploy 算好、校验过，模板自己不再推导默认值：
;   AppName     应用名（= exe 名去掉 .exe = 暂存目录名）
;   AppGuid     36 位 GUID，不带花括号
;   AppVersion  短版本号；决定安装包文件名
;   SourceDir   暂存目录绝对路径，里面有 exe 和全部要打包的文件
;   OutputDir   安装包输出目录绝对路径
;   IsUpgrade   1 = 升级模式：先卸载旧版，装进不带版本号的固定目录；再装同一版本也只更新。
;               0 = 保留模式：每个版本一个 <应用名>\<版本> 目录并存，只卸载同版本。
;
; 安装包必须叫 "<AppName> <AppVersion> Installer.exe"。QDeploy 靠这个文件名判断本次
; 是否成功，所以 OutputBaseFilename 不能改。
; ============================================================

#define AppExeName AppName + ".exe"

[Setup]
; ISPP 的 {#AppGuid} 只输出裸 GUID，替换时还会吃掉结尾的 }：这里写三个 { 两个 }，
; 预处理后才是 Inno 要的 AppId={{GUID}（两个 { 是 Inno 的转义，AppId 值仍是 {GUID}）。
AppId={{{#AppGuid}}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=Chengdu Chuangkesheng Electronic Technology Co., Ltd.
AppPublisherURL=https://www.cdcks.net/
AppSupportURL=https://www.cdcks.net/
AppUpdatesURL=https://www.cdcks.net/
DefaultDirName={code:GetDefaultDirName}
UninstallDisplayIcon={app}\{#AppExeName}
; 64 位 Windows 与 Windows 11 on Arm；32 位系统不在支持范围
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
; Inno Setup 7 起安装程序本体也编成 64 位（高熵 ASLR）；6.x 没有这条指令
#if VER >= EncodeVer(7,0,0)
SetupArchitecture=x64
#endif
DisableProgramGroupPage=yes
; 按当前用户安装，不弹 UAC
PrivilegesRequired=lowest
OutputDir={#OutputDir}
OutputBaseFilename={#AppName} {#AppVersion} Installer
SolidCompression=yes
WizardStyle=modern windows11
UsePreviousAppDir=no
; 只出中文界面，不弹语言选择框
ShowLanguageDialog=no

[Languages]
; Inno Setup 7 起自带官方简体中文；6.x 需自行放入 Languages\ 目录
Name: "cn"; MessagesFile: "compiler:Languages\ChineseSimplified.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}";

[Files]
; 暂存目录里的一切都进安装目录；MinGW 运行库已由部署阶段拷好，这里没有 VC 运行库要处理
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
#if IsUpgrade
; 升级模式装进固定目录，快捷方式也不带版本号，升级时原地覆盖
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExeName}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExeName}"; Tasks: desktopicon
#else
; 保留模式每版一个版本目录，快捷方式带版本号以便区分
Name: "{autoprograms}\{#AppName} {#AppVersion}"; Filename: "{app}\{#AppExeName}"
Name: "{autodesktop}\{#AppName} {#AppVersion}"; Filename: "{app}\{#AppExeName}"; Tasks: desktopicon
#endif

[Code]
{ 卸载会删掉注册表里的安装记录，所以先把旧安装位置记下来，安装目录推导靠它。 }
var
  CapturedInstallLocation: String;

procedure SplitCommandLine(CommandLine: String; var ExePath: String; var Params: String);
var
  P: Integer;
begin
  CommandLine := Trim(CommandLine);

  if Copy(CommandLine, 1, 1) = '"' then
  begin
    Delete(CommandLine, 1, 1);
    P := Pos('"', CommandLine);
    ExePath := Copy(CommandLine, 1, P - 1);
    Params := Trim(Copy(CommandLine, P + 1, MaxInt));
  end
  else
  begin
    P := Pos(' ', CommandLine);
    if P > 0 then
    begin
      ExePath := Copy(CommandLine, 1, P - 1);
      Params := Trim(Copy(CommandLine, P + 1, MaxInt));
    end
    else
    begin
      ExePath := CommandLine;
      Params := '';
    end;
  end;
end;

{ 旧安装记录的 InstallLocation；去掉尾部斜杠，免得拼目录时多出一层空路径。 }
function ReadInstallLocation(): String;
var
  SubKey: String;
  InstallLocation: String;
begin
  SubKey := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{' + '{#AppGuid}' + '}_is1';

  { 依次尝试 HKCU → HKLM64 → HKLM，查找任意版本的旧安装记录 }
  if not RegQueryStringValue(HKCU, SubKey, 'InstallLocation', InstallLocation) then
    if not RegQueryStringValue(HKLM64, SubKey, 'InstallLocation', InstallLocation) then
      RegQueryStringValue(HKLM, SubKey, 'InstallLocation', InstallLocation);

  StringChangeEx(InstallLocation, '/', '\', True);
  while (Length(InstallLocation) > 1) and (InstallLocation[Length(InstallLocation)] = '\') do
    Delete(InstallLocation, Length(InstallLocation), 1);

  Result := InstallLocation;
end;

{ 判断路径最后一段是不是版本号目录，如 1.1.5 / v1.1.5；SATB 这类名字不算。 }
function LooksLikeVersion(Seg: String): Boolean;
var
  I: Integer;
  Dots: Integer;
  C: Char;
begin
  Result := False;
  if Seg = '' then
    Exit;
  if (Seg[1] = 'v') or (Seg[1] = 'V') then
    Delete(Seg, 1, 1);
  if Seg = '' then
    Exit;
  if (Seg[1] < '0') or (Seg[1] > '9') then
    Exit;

  Dots := 0;
  for I := 1 to Length(Seg) do
  begin
    C := Seg[I];
    if C = '.' then
      Inc(Dots)
    else if (C < '0') or (C > '9') then
      Exit;
  end;
  Result := Dots > 0;
end;

function TryUninstallPrevious(RootKey: Integer): Boolean;
var
  SubKey: String;
  InstalledVersion: String;
  QuietUninstallString: String;
  ExePath: String;
  Params: String;
  ResultCode: Integer;
begin
  Result := True;

  SubKey := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{' + '{#AppGuid}' + '}_is1';

  if not RegQueryStringValue(RootKey, SubKey, 'DisplayVersion', InstalledVersion) then
    Exit;

  { 保留模式只卸载同版本；升级模式卸载任意旧版本 }
  if ({#IsUpgrade} = 0) and (InstalledVersion <> '{#AppVersion}') then
    Exit;

  if not RegQueryStringValue(RootKey, SubKey, 'QuietUninstallString', QuietUninstallString) then
  begin
    if not RegQueryStringValue(RootKey, SubKey, 'UninstallString', QuietUninstallString) then
    begin
      MsgBox('检测到已安装旧版本，但未找到卸载程序。安装将停止。', mbError, MB_OK);
      Result := False;
      Exit;
    end;
  end;

  SplitCommandLine(QuietUninstallString, ExePath, Params);

  if Pos('/SILENT', UpperCase(Params)) = 0 then
    Params := Params + ' /VERYSILENT /SUPPRESSMSGBOXES /NORESTART';

  if not Exec(ExePath, Params, '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
  begin
    MsgBox('卸载旧版本失败，安装将停止。', mbError, MB_OK);
    Result := False;
    Exit;
  end;

  if ResultCode <> 0 then
  begin
    MsgBox('卸载旧版本未成功完成，退出码：' + IntToStr(ResultCode) + '。安装将停止。', mbError, MB_OK);
    Result := False;
    Exit;
  end;
end;

function InitializeSetup(): Boolean;
begin
  Result := True;

  { 必须在卸载之前读：卸载会删掉注册表记录 }
  CapturedInstallLocation := ReadInstallLocation();

  { 当前用户安装记录 }
  if not TryUninstallPrevious(HKCU) then
  begin
    Result := False;
    Exit;
  end;

  { 64 位系统级安装记录 }
  if not TryUninstallPrevious(HKLM64) then
  begin
    Result := False;
    Exit;
  end;

  { 兼容 32 位注册表视图 }
  if not TryUninstallPrevious(HKLM) then
  begin
    Result := False;
    Exit;
  end;
end;

function GetDefaultDirName(Param: String): String;
var
  BaseDir: String;
  LastSlash: Integer;
  Leaf: String;
begin
  BaseDir := CapturedInstallLocation;

  if BaseDir <> '' then
  begin
    LastSlash := RPos('\', BaseDir);
    if LastSlash > 0 then
      Leaf := Copy(BaseDir, LastSlash + 1, MaxInt)
    else
      Leaf := BaseDir;

    if {#IsUpgrade} = 1 then
    begin
      { 升级模式：装进不带版本号的固定目录。旧路径最后一段是版本号时退到父目录，
        例：C:\Program Files\SATB\1.1.5 或 ...\v1.1.5 → C:\Program Files\SATB }
      if (LastSlash > 0) and LooksLikeVersion(Leaf) then
        Result := Copy(BaseDir, 1, LastSlash - 1)
      else
        Result := BaseDir;
    end
    else
    begin
      { 保留模式：每版一个兄弟版本目录。旧路径最后一段已经是版本号时退到父目录再拼；
        旧路径是固定目录（从升级模式切回来）时就拼在它下面，别跑到上一级去 }
      if (LastSlash > 0) and LooksLikeVersion(Leaf) then
        Result := Copy(BaseDir, 1, LastSlash - 1) + '\{#AppVersion}'
      else
        Result := BaseDir + '\{#AppVersion}';
    end;
  end
  else if {#IsUpgrade} = 1 then
    Result := ExpandConstant('{autopf}') + '\{#AppName}'
  else
    Result := ExpandConstant('{autopf}') + '\{#AppName}\{#AppVersion}';
end;
